(function (root, factory) {
    const utilities = factory();

    if (typeof module === "object" && module.exports) {
        module.exports = utilities;
    } else {
        root.FinovaFinanceUtils = utilities;
    }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    function isValidISODate(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(Date.UTC(year, month - 1, day));
        return date.getUTCFullYear() === year &&
            date.getUTCMonth() === month - 1 &&
            date.getUTCDate() === day;
    }

    function filterSortPaginateTransactions(items, options = {}) {
        const search = String(options.search || "").trim().toLocaleLowerCase();
        const type = options.type || "all";
        const category = options.category || "all";
        const sortBy = ["title", "category", "date", "type", "amount"].includes(options.sortBy)
            ? options.sortBy
            : "date";
        const direction = options.sortDirection === "asc" ? 1 : -1;
        const pageSize = Math.max(1, Math.min(100, Math.floor(Number(options.pageSize) || 10)));
        const requestedPage = Math.max(1, Math.floor(Number(options.page) || 1));

        const filtered = (Array.isArray(items) ? items : [])
            .filter(item => {
                const title = String(item.title || "").toLocaleLowerCase();
                const itemCategory = String(item.category || "").toLocaleLowerCase();
                return (!search || title.includes(search) || itemCategory.includes(search)) &&
                    (type === "all" || item.type === type) &&
                    (category === "all" || item.category === category);
            })
            .sort((a, b) => {
                const left = a[sortBy];
                const right = b[sortBy];
                let comparison;

                if (sortBy === "amount") {
                    comparison = Number(left) - Number(right);
                } else {
                    comparison = String(left || "").localeCompare(String(right || ""), undefined, {
                        numeric: true,
                        sensitivity: "base"
                    });
                }

                if (!comparison) {
                    comparison = String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
                }
                return comparison * direction;
            });

        const totalItems = filtered.length;
        const totalPages = Math.ceil(totalItems / pageSize);
        const page = totalPages ? Math.min(requestedPage, totalPages) : 1;
        const start = (page - 1) * pageSize;

        return {
            items: filtered.slice(start, start + pageSize),
            totalItems,
            totalPages,
            page,
            pageSize
        };
    }

    function isValidFinancialEvents(events, categories, maxAmount) {
        if (!Array.isArray(events) || events.length > 50000) return false;

        return events.every(event => {
            const validId = event &&
                ["number", "string"].includes(typeof event.id) &&
                String(event.id).trim() !== "" &&
                (typeof event.id !== "number" || Number.isFinite(event.id));
            const hasAmount = event &&
                (typeof event.amount === "number" ||
                    (typeof event.amount === "string" && event.amount.trim() !== ""));
            const amount = hasAmount ? Number(event.amount) : NaN;

            return validId &&
                typeof event === "object" &&
                typeof event.title === "string" &&
                event.title.trim() !== "" &&
                event.title.length <= 80 &&
                Number.isFinite(amount) &&
                amount >= 0 &&
                amount <= maxAmount &&
                categories.includes(event.category) &&
                isValidISODate(event.date) &&
                (event.paid === undefined || typeof event.paid === "boolean") &&
                (event.notes === undefined || (typeof event.notes === "string" && event.notes.length <= 1000)) &&
                (event.recurringId === undefined ||
                    (["number", "string"].includes(typeof event.recurringId) &&
                        (typeof event.recurringId !== "number" || Number.isFinite(event.recurringId)))) &&
                (event.reminderId === undefined ||
                    (["number", "string"].includes(typeof event.reminderId) &&
                        (typeof event.reminderId !== "number" || Number.isFinite(event.reminderId))));
        });
    }

    function getUpcomingPayments(events, schedules, today) {
        const calendarEvents = Array.isArray(events) ? events : [];
        const upcomingEvents = calendarEvents
            .filter(event => event && !event.paid && isValidISODate(event.date) && event.date >= today);

        const upcomingSchedules = (Array.isArray(schedules) ? schedules : [])
            .filter(schedule =>
                schedule &&
                schedule.kind === "payment" &&
                schedule.active === true &&
                isValidISODate(schedule.nextDate) &&
                schedule.nextDate >= today &&
                !calendarEvents.some(event =>
                    event.date === schedule.nextDate &&
                    (String(event.recurringId || "") === String(schedule.id) ||
                        String(event.reminderId || "") === String(schedule.legacyReminderId || schedule.id))
                )
            )
            .map(schedule => ({
                id: `recurring-schedule-${schedule.id}`,
                scheduleId: schedule.id,
                title: schedule.title,
                amount: Number(schedule.amount),
                category: schedule.category,
                date: schedule.nextDate,
                paid: false,
                isRecurringSchedule: true,
                notes: `Recurring ${schedule.frequency} payment`
            }));

        return [...upcomingEvents, ...upcomingSchedules]
            .sort((a, b) => a.date.localeCompare(b.date) ||
                String(a.title).localeCompare(String(b.title), undefined, { sensitivity: "base" }));
    }

    return {
        filterSortPaginateTransactions,
        getUpcomingPayments,
        isValidFinancialEvents,
        isValidISODate
    };
}));
