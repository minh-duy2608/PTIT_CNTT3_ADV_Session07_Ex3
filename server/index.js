import {createServer} from 'node:http';
import {db} from './db.js';
import {normalizeEquipment, parseEquipment} from './equipment.js';

const send = (response, status, body) => {
  response.writeHead(status, {'content-type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(body));
};

const readJson = async (request) => {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return JSON.parse(raw);
};

const BOOKING_SELECT = `
  SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title,
         b.date, b.start_time AS startTime, b.end_time AS endTime, b.equipment
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
`;

const formatBooking = (row) => ({
  ...row,
  equipment: parseEquipment(row.equipment),
});

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/rooms') {
    return send(response, 200, db.prepare('SELECT * FROM rooms').all());
  }
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    const owner = url.searchParams.get('owner');
    const baseQuery = `${BOOKING_SELECT} WHERE b.cancelled_at IS NULL`;
    const rows = owner
      ? db.prepare(`${baseQuery} AND b.owner = ? ORDER BY b.date ASC, b.start_time ASC`).all(owner)
      : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC`).all();
    return send(response, 200, rows.map(formatBooking));
  }
  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Dữ liệu gửi lên không đúng định dạng'});
    }
    const {roomId, owner, title, date, startTime, endTime, equipment} = body || {};
    const missing = [];
    if (!roomId) missing.push('Phòng');
    if (!String(owner || '').trim()) missing.push('Người đặt');
    if (!String(title || '').trim()) missing.push('Nội dung');
    if (!date) missing.push('Ngày');
    if (!startTime) missing.push('Giờ bắt đầu');
    if (!endTime) missing.push('Giờ kết thúc');
    if (missing.length > 0) {
      return send(response, 400, {error: `Vui lòng nhập đầy đủ: ${missing.join(', ')}`});
    }
    if (endTime <= startTime) {
      return send(response, 400, {error: 'Giờ kết thúc phải sau giờ bắt đầu'});
    }
    const normalizedEquipment = normalizeEquipment(equipment);
    if (!normalizedEquipment.ok) {
      return send(response, 400, {error: normalizedEquipment.error});
    }
    const clash = db
      .prepare('SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND start_time < ? AND end_time > ?')
      .get(roomId, date, endTime, startTime);
    if (clash) return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    db.prepare(
      'INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, equipment) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(
      roomId,
      String(owner).trim(),
      String(title).trim(),
      date,
      startTime,
      endTime,
      JSON.stringify(normalizedEquipment.value),
    );
    return send(response, 201, {ok: true});
  }
  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if (request.method === 'PATCH' && cancelMatch) {
    const id = Number(cancelMatch[1]);
    const result = db
      .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
      .run(new Date().toISOString(), id);
    if (result.changes === 0) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    return send(response, 200, {ok: true});
  }
  const rescheduleMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/reschedule$/);
  if (request.method === 'PATCH' && rescheduleMatch) {
    const id = Number(rescheduleMatch[1]);
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Dữ liệu gửi lên không đúng định dạng'});
    }
    const {startTime, endTime} = body || {};
    const missing = [];
    if (!startTime) missing.push('Giờ bắt đầu');
    if (!endTime) missing.push('Giờ kết thúc');
    if (missing.length > 0) {
      return send(response, 400, {error: `Vui lòng nhập đầy đủ: ${missing.join(', ')}`});
    }
    if (endTime <= startTime) {
      return send(response, 400, {error: 'Giờ kết thúc phải sau giờ bắt đầu'});
    }
    const existing = db
      .prepare('SELECT id, room_id, owner, title, date, equipment FROM bookings WHERE id = ? AND cancelled_at IS NULL')
      .get(id);
    if (!existing) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    const clash = db
      .prepare('SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND id != ? AND start_time < ? AND end_time > ?')
      .get(existing.room_id, existing.date, id, endTime, startTime);
    if (clash) {
      return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    }
    let newId;
    db.exec('BEGIN');
    try {
      const updated = db
        .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
        .run(new Date().toISOString(), id);
      if (updated.changes === 0) {
        db.exec('ROLLBACK');
        return send(response, 404, {error: 'Không tìm thấy'});
      }
      const inserted = db
        .prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, equipment) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(
          existing.room_id,
          existing.owner,
          existing.title,
          existing.date,
          startTime,
          endTime,
          existing.equipment ?? '[]',
        );
      newId = Number(inserted.lastInsertRowid);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const booking = formatBooking(db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(newId));
    return send(response, 200, {ok: true, booking});
  }
  return send(response, 404, {error: 'Không tìm thấy'});
}).listen(5191, () => console.log('API: http://localhost:5191'));
