import { clsx, type ClassValue } from "clsx";
import { eachDayOfInterval, format, isSameDay, subDays } from "date-fns";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function convertAmountToMiliunits(amount: number) {
  return Math.round(amount * 1000);
}

export function convertAmountFromMiliunits(amount: number) {
  return amount / 1000;
}

export function formatCurrency(value: number) {
  return Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function calculatePercentageChange(oldValue: number, newValue: number) {
  if (oldValue === 0) {
    return oldValue === newValue ? 0 : 100;
  }
  return ((newValue - oldValue) / oldValue) * 100;
}

export function fillMissingDays(
  activeDays: {
    date: Date;
    income: number;
    expenses: number;
  }[],
  startDate: Date,
  endDate: Date
) {
  if (activeDays.length === 0) return [];

  const allDays = eachDayOfInterval({ start: startDate, end: endDate });

  const transactionsByDate = allDays.map((date) => {
    const day = activeDays.find((day) => isSameDay(day.date, date));
    return (
      day || {
        date,
        income: 0,
        expenses: 0,
      }
    );
  });

  return transactionsByDate;
}

export type Period = {
  fromDate: string | Date | undefined;
  toDate: string | Date | undefined;
};

export function formatDateRange(period?: Period) {
  const defaultToDate = new Date();
  const defaultFromDate = subDays(defaultToDate, 30);

  if (!period?.fromDate) {
    return `${format(defaultFromDate, "LLL dd")} - ${format(
      defaultToDate,
      "LLL dd, y"
    )}`;
  }

  if (period.toDate) {
    return `${format(period.fromDate, "LLL dd")} - ${format(
      period.toDate,
      "LLL dd, y"
    )}`;
  }

  return format(period.fromDate, "LLL dd, y");
}

export function formatPercentage(
  value: number,
  options: { addPrefix?: boolean } = {
    addPrefix: false,
  }
) {
  const result = Intl.NumberFormat("en-GB", {
    style: "percent",
  }).format(value / 100);

  if (options.addPrefix && value > 0) {
    return `+${result}`;
  }

  return result;
}
