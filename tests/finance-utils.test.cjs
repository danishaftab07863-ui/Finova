"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
    filterSortPaginateTransactions,
    getUpcomingPayments,
    isValidFinancialEvents,
    isValidISODate
} = require("../js/finance-utils.js");

const transactions = [
    { id: 1, title: "Coffee", amount: 150, type: "expense", category: "Food", date: "2026-02-01" },
    { id: 2, title: "Salary", amount: 45000, type: "income", category: "Salary", date: "2026-02-03" },
    { id: 3, title: "Groceries", amount: 1200, type: "expense", category: "Food", date: "2026-02-02" }
];

test("filters and sorts transactions before pagination", () => {
    const result = filterSortPaginateTransactions(transactions, {
        search: "food",
        type: "expense",
        sortBy: "amount",
        sortDirection: "desc",
        pageSize: 1
    });

    assert.equal(result.totalItems, 2);
    assert.equal(result.totalPages, 2);
    assert.equal(result.items[0].title, "Groceries");
});

test("clamps requested pages and returns an empty page for no matches", () => {
    const lastPage = filterSortPaginateTransactions(transactions, {
        page: 99,
        pageSize: 2
    });
    const empty = filterSortPaginateTransactions(transactions, {
        search: "not found",
        page: 4
    });

    assert.equal(lastPage.page, 2);
    assert.equal(lastPage.items.length, 1);
    assert.equal(empty.page, 1);
    assert.deepEqual(empty.items, []);
});

test("validates calendar event dates and data before restore", () => {
    const validEvent = {
        id: "event-1",
        title: "Rent",
        amount: 1200,
        category: "Rent",
        date: "2026-12-31",
        paid: false,
        notes: ""
    };

    assert.equal(isValidISODate("2024-02-29"), true);
    assert.equal(isValidISODate("2025-02-29"), false);
    assert.equal(isValidFinancialEvents([validEvent], ["Rent"], 1_000_000), true);
    assert.equal(isValidFinancialEvents([{ ...validEvent, date: "2026-02-30" }], ["Rent"], 1_000_000), false);
    assert.equal(isValidFinancialEvents([{ ...validEvent, amount: -1 }], ["Rent"], 1_000_000), false);
    assert.equal(isValidFinancialEvents([{ ...validEvent, amount: null }], ["Rent"], 1_000_000), false);
    assert.equal(isValidFinancialEvents([{ ...validEvent, id: NaN }], ["Rent"], 1_000_000), false);
});

test("combines calendar events with active recurring payment schedules", () => {
    const events = [
        { id: "paid", title: "Paid bill", amount: 10, category: "Bills", date: "2026-12-15", paid: true },
        { id: "late", title: "Past bill", amount: 10, category: "Bills", date: "2026-12-01", paid: false },
        { id: "manual", recurringId: "already-listed", title: "Water bill", amount: 10, category: "Bills", date: "2026-12-18", paid: false }
    ];
    const schedules = [
        { id: "rent", kind: "payment", active: true, title: "Rent", amount: 1000, category: "Bills", frequency: "monthly", nextDate: "2026-12-16" },
        { id: "paused", kind: "payment", active: false, title: "Paused bill", amount: 20, category: "Bills", frequency: "monthly", nextDate: "2026-12-17" },
        { id: "transaction", kind: "transaction", active: true, title: "Auto expense", amount: 20, category: "Bills", frequency: "monthly", nextDate: "2026-12-17" },
        { id: "already-listed", kind: "payment", active: true, title: "Water", amount: 10, category: "Bills", frequency: "monthly", nextDate: "2026-12-18" }
    ];

    const upcoming = getUpcomingPayments(events, schedules, "2026-12-12");

    assert.deepEqual(upcoming.map(item => item.title), ["Rent", "Water bill"]);
    assert.equal(upcoming[0].isRecurringSchedule, true);
    assert.equal(upcoming[0].scheduleId, "rent");
});
