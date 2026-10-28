import { DateTime } from "luxon";
import { configError } from "../llm/errors.js";

const userError = (message) => Object.assign(configError(message), { status: 400 });

/**
 * Local civil time at the birthplace -> the UTC instant, using the historical rules of that
 * IANA time zone (so old dates, wartime offsets and daylight saving are handled).
 */
export function localToUtc({ date, time, zone }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw userError("Enter the date of birth as a full date.");
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) throw userError("Enter the time of birth as 24-hour HH:MM (or HH:MM:SS), for example 14:30.");
  const dt = DateTime.fromISO(`${date}T${time}`, { zone });
  if (!dt.isValid) throw userError("That date, time or time zone is not valid.");
  return { utc: dt.toUTC().toJSDate(), offset: dt.toFormat("ZZ"), zone: dt.zoneName };
}
