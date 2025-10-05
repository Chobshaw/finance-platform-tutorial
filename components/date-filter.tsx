"use client";

import { useGetAccounts } from "@/features/accounts/api/use-get-accounts";
import qs from "query-string";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { use, useState } from "react";
import { format, subDays } from "date-fns";
import { DateRange } from "react-day-picker";
import { ChevronDown } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverClose,
} from "@/components/ui/popover";
import { useGetSummary } from "@/features/summary/api/use-get-summary";

import { cn, formatDateRange } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";

export const DateFilter = () => {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const fromDate = params.get("fromDate") || "";
  const toDate = params.get("toDate") || "";
  const accountId = params.get("accountId") || "";

  const defaultToDate = new Date();
  const defaultFromDate = subDays(defaultToDate, 30);

  const paramState = {
    from: fromDate ? new Date(fromDate) : defaultFromDate,
    to: toDate ? new Date(toDate) : defaultToDate,
  };

  const [date, setDate] = useState<DateRange | undefined>(paramState);

  const pushToUrl = (dateRange: DateRange | undefined) => {
    const query = {
      fromDate: format(dateRange?.from || defaultFromDate, "yyyy-MM-dd"),
      toDate: format(dateRange?.to || defaultToDate, "yyyy-MM-dd"),
      accountId: accountId,
    };

    const url = qs.stringifyUrl(
      { url: pathname, query },
      { skipNull: true, skipEmptyString: true }
    );

    router.push(url);
  };

  const onReset = () => {
    setDate(undefined);
    pushToUrl(undefined);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          disabled={false}
          size="sm"
          variant="outline"
          className="lg:w-auto w-full h-9 rounded-md px-3 font-normal bg-white/10 hover:bg-white/20 hover:text-white border-none focus:ring-offset-0 focus:ring-transparent outline-none text-white focus:bg-white/30 transition"
        >
          <span>
            {formatDateRange({ fromDate: date?.from, toDate: date?.to })}
          </span>
          <ChevronDown className="ml-2 size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          autoFocus
          numberOfMonths={2}
          mode="range"
          defaultMonth={date?.from}
          selected={date}
          onSelect={setDate}
          disabled={false}
        />
        <div className="p-4 w-full flex items-center gap-x-2">
          <PopoverClose asChild>
            <Button
              onClick={onReset}
              disabled={!date?.from || !date?.to}
              className="flex-1"
              variant="outline"
            >
              Reset
            </Button>
          </PopoverClose>
          <PopoverClose asChild>
            <Button
              onClick={() => pushToUrl(date)}
              disabled={!date?.from || !date?.to}
              className="flex-1"
            >
              Apply
            </Button>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  );
};
