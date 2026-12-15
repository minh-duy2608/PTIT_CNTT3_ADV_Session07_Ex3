export const ALLOWED_EQUIPMENT = ['Máy chiếu', 'Micro', 'Bảng trắng'];

const ALLOWED_SET = new Set(ALLOWED_EQUIPMENT);
const INVALID_EQUIPMENT_ERROR = 'Thiết bị không hợp lệ. Chỉ chấp nhận: Máy chiếu, Micro, Bảng trắng';

export function normalizeEquipment(input) {
  if (input === undefined || input === null) {
    return {ok: true, value: []};
  }
  if (!Array.isArray(input)) {
    return {ok: false, error: INVALID_EQUIPMENT_ERROR};
  }
  for (const item of input) {
    if (typeof item !== 'string' || !ALLOWED_SET.has(item)) {
      return {ok: false, error: INVALID_EQUIPMENT_ERROR};
    }
  }
  return {
    ok: true,
    value: ALLOWED_EQUIPMENT.filter((item) => input.includes(item)),
  };
}

export function parseEquipment(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return ALLOWED_EQUIPMENT.filter((item) => parsed.includes(item));
  } catch {
    return [];
  }
}
