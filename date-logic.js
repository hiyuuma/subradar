(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.SubRadarDateLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const DAY_MS = 24 * 60 * 60 * 1000;

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function isLeapYear(year) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  }

  function daysInMonth(year, month) {
    const lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return lengths[month - 1];
  }

  function parseDateParts(dateString) {
    if (typeof dateString !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
    return { year, month, day };
  }

  function isValidDateString(dateString) {
    return parseDateParts(dateString) !== null;
  }

  function toDateString(year, month, day) {
    return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
  }

  // Howard Hinnant's days-from-civil algorithm. Keeps date-only arithmetic
  // independent from timestamps and local time zones.
  function daysFromCivil(year, month, day) {
    const adjustedYear = month <= 2 ? year - 1 : year;
    const era = Math.floor(adjustedYear / 400);
    const yearOfEra = adjustedYear - era * 400;
    const adjustedMonth = month > 2 ? month - 3 : month + 9;
    const dayOfYear = Math.floor((153 * adjustedMonth + 2) / 5) + day - 1;
    const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
    return era * 146097 + dayOfEra - 719468;
  }

  function serialDay(dateString) {
    const parts = parseDateParts(dateString);
    if (!parts) throw new Error(`Invalid date: ${dateString}`);
    return daysFromCivil(parts.year, parts.month, parts.day);
  }

  function civilFromSerialDay(serial) {
    const shifted = serial + 719468;
    const era = Math.floor(shifted / 146097);
    const dayOfEra = shifted - era * 146097;
    const yearOfEra = Math.floor(
      (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
    );
    const year = yearOfEra + era * 400;
    const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
    const monthPrime = Math.floor((5 * dayOfYear + 2) / 153);
    const day = dayOfYear - Math.floor((153 * monthPrime + 2) / 5) + 1;
    const month = monthPrime + (monthPrime < 10 ? 3 : -9);
    return { year: month <= 2 ? year + 1 : year, month, day };
  }

  function addDays(dateString, daysToAdd) {
    if (!Number.isInteger(daysToAdd)) throw new Error('daysToAdd must be an integer');
    const parts = civilFromSerialDay(serialDay(dateString) + daysToAdd);
    return toDateString(parts.year, parts.month, parts.day);
  }

  function compareDateStrings(a, b) {
    return serialDay(a) - serialDay(b);
  }

  function daysBetween(fromDateString, toDateString) {
    return serialDay(toDateString) - serialDay(fromDateString);
  }

  function daysUntil(targetDateString, referenceDateString) {
    return daysBetween(referenceDateString, targetDateString);
  }

  function addMonthsClamped(dateString, monthsToAdd) {
    const parts = parseDateParts(dateString);
    if (!parts) throw new Error(`Invalid date: ${dateString}`);
    if (!Number.isInteger(monthsToAdd)) throw new Error('monthsToAdd must be an integer');

    const zeroBasedMonth = parts.year * 12 + (parts.month - 1) + monthsToAdd;
    const year = Math.floor(zeroBasedMonth / 12);
    const month = zeroBasedMonth - year * 12 + 1;
    const day = Math.min(parts.day, daysInMonth(year, month));
    return toDateString(year, month, day);
  }

  function addYearsClamped(dateString, yearsToAdd) {
    if (!Number.isInteger(yearsToAdd)) throw new Error('yearsToAdd must be an integer');
    return addMonthsClamped(dateString, yearsToAdd * 12);
  }

  function nextRenewalDate(anchorDateString, cycle, referenceDateString) {
    if (!isValidDateString(anchorDateString)) throw new Error(`Invalid date: ${anchorDateString}`);
    if (!isValidDateString(referenceDateString)) throw new Error(`Invalid reference date: ${referenceDateString}`);
    if (!['monthly', 'yearly', 'once'].includes(cycle)) throw new Error(`Unknown cycle: ${cycle}`);
    if (cycle === 'once') return anchorDateString;

    const anchor = parseDateParts(anchorDateString);
    const reference = parseDateParts(referenceDateString);
    let count;

    if (cycle === 'monthly') {
      count = Math.max(0, (reference.year - anchor.year) * 12 + reference.month - anchor.month);
      let candidate = addMonthsClamped(anchorDateString, count);
      while (compareDateStrings(candidate, referenceDateString) < 0) {
        count += 1;
        candidate = addMonthsClamped(anchorDateString, count);
      }
      return candidate;
    }

    count = Math.max(0, reference.year - anchor.year);
    let candidate = addYearsClamped(anchorDateString, count);
    while (compareDateStrings(candidate, referenceDateString) < 0) {
      count += 1;
      candidate = addYearsClamped(anchorDateString, count);
    }
    return candidate;
  }

  function classifyByDays(days) {
    if (!Number.isFinite(days)) throw new Error('days must be finite');
    if (days < 0) return 'expired';
    if (days <= 7) return 'within7';
    if (days <= 30) return 'within30';
    return 'later';
  }

  function todayString(now) {
    const date = now instanceof Date ? now : new Date();
    return toDateString(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  function monthlyAmount(item) {
    if (!item || item.status === 'ended' || item.cycle === 'once') return 0;
    const amount = Number(item.amount);
    if (!Number.isFinite(amount)) return 0;
    if (item.cycle === 'monthly') return amount;
    if (item.cycle === 'yearly') return amount / 12;
    return 0;
  }

  function monthlyTotals(items) {
    const totals = { JPY: 0, USD: 0 };
    for (const item of items || []) {
      if (!totals.hasOwnProperty(item.currency)) continue;
      totals[item.currency] += monthlyAmount(item);
    }
    return totals;
  }

  function itemWithDeadline(item, referenceDateString) {
    const effectiveDate = nextRenewalDate(item.dueDate, item.cycle, referenceDateString);
    const days = daysUntil(effectiveDate, referenceDateString);
    return {
      ...item,
      effectiveDate,
      days,
      group: classifyByDays(days),
    };
  }

  return {
    DAY_MS,
    isLeapYear,
    daysInMonth,
    parseDateParts,
    isValidDateString,
    toDateString,
    addDays,
    compareDateStrings,
    daysBetween,
    daysUntil,
    addMonthsClamped,
    addYearsClamped,
    nextRenewalDate,
    classifyByDays,
    todayString,
    monthlyAmount,
    monthlyTotals,
    itemWithDeadline,
  };
});
