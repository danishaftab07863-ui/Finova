
"use strict";

/* =========================================
   FINOVA - SMART FINANCE MANAGER
   Core, Dashboard, Transactions, Budget
   Category-wise Budget Tracker
========================================= */

// CONFIG
const STORAGE_KEY = "finova_transactions";
const SETTINGS_KEY = "finova_settings";
const RECURRING_KEY = "finova_recurring";

const BACKUP_VERSION = 2;
const MAX_IMPORT_FILE_SIZE = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 5000;
const MAX_BACKUP_FILE_SIZE = 10 * 1024 * 1024;
const MAX_AMOUNT = 1000000000000;
const financeUtils = window.FinovaFinanceUtils;

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
});

const formatMoney = amount => currency.format(Number(amount) || 0);

const defaultSettings = {
    budget: 20000,
    goalName: "New Laptop",
    goalTarget: 50000,
    goalSaved: 12000,
    profileName: "Danish Aftab",
    darkMode: false,
    categoryBudgets: {}
};

const defaultTransactions = [
    { id: 1, title: "Monthly Salary", amount: 45000, type: "income", category: "Salary", date: getLocalDate() },
    { id: 2, title: "Grocery Shopping", amount: 2500, type: "expense", category: "Food", date: getLocalDate() },
    { id: 3, title: "Freelance Project", amount: 8500, type: "income", category: "Other", date: getLocalDate() },
    { id: 4, title: "Internet Bill", amount: 999, type: "expense", category: "Bills", date: getLocalDate() },
    { id: 5, title: "Online Course", amount: 1500, type: "expense", category: "Education", date: getLocalDate() }
];

const allowedCategories = [
    "Salary", "Food", "Shopping", "Transport", "Bills",
    "Entertainment", "Education", "Health", "Other"
];

const expenseCategories = allowedCategories.filter(
    category => category !== "Salary"
);

const categoryIcons = {
    Salary: "fa-money-bill-wave",
    Food: "fa-utensils",
    Shopping: "fa-bag-shopping",
    Transport: "fa-car",
    Bills: "fa-file-invoice",
    Entertainment: "fa-film",
    Education: "fa-graduation-cap",
    Health: "fa-heart-pulse",
    Other: "fa-wallet"
};

// DATE HELPERS
function getLocalDate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatDate(date) {
    if (!date) return "";

    return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function isValidDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return false;

    const [year, month, day] = date.split("-").map(Number);
    const parsed = new Date(year, month - 1, day);

    return parsed.getFullYear() === year &&
        parsed.getMonth() === month - 1 &&
        parsed.getDate() === day;
}

function getDateOffset(days) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - days + 1);
    return getLocalDate(date);
}

// GENERAL HELPERS
function isValidAmount(amount) {
    return Number.isFinite(Number(amount)) &&
        Number(amount) > 0 &&
        Number(amount) <= MAX_AMOUNT;
}

function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}

function loadJSON(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : JSON.parse(value);
    } catch (error) {
        console.error(`Unable to load ${key}:`, error);
        return fallback;
    }
}

function saveJSON(key, value, message = "Unable to save data.") {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        console.error(`Unable to save ${key}:`, error);
        showToast(message);
        return false;
    }
}

let confirmAction = null;
let lastModalTrigger = null;
const modalFocusReturn = new Map();

function openConfirm(message, onConfirm) {
    const dialog = $("#confirmDialog");
    const messageElement = $("#confirmMessage");
    if (!dialog || !messageElement) return;

    confirmAction = typeof onConfirm === "function" ? onConfirm : null;
    messageElement.textContent = message;
    lastModalTrigger = document.activeElement;
    dialog.classList.add("show");
    dialog.setAttribute("aria-hidden", "false");
    setTimeout(() => $("#confirmCancelBtn")?.focus(), 50);
}

function closeConfirm() {
    const dialog = $("#confirmDialog");
    if (!dialog) return;

    dialog.classList.remove("show");
    dialog.setAttribute("aria-hidden", "true");
    confirmAction = null;
    lastModalTrigger?.focus?.();
    lastModalTrigger = null;
}

function setupConfirmDialog() {
    $("#confirmCancelBtn")?.addEventListener("click", closeConfirm);
    $("#confirmAcceptBtn")?.addEventListener("click", () => {
        const action = confirmAction;
        closeConfirm();
        action?.();
    });
    $("#confirmDialog")?.addEventListener("click", event => {
        if (event.target === $("#confirmDialog")) closeConfirm();
    });
}

function setupModalAccessibility() {
    const overlays = $$(".modal-overlay");
    overlays.forEach(overlay => {
        if (!overlay.hasAttribute("role")) overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        const heading = overlay.querySelector(".modal-header h2");
        if (heading) {
            if (!heading.id) heading.id = `${overlay.id || "modal"}Title`;
            if (!overlay.hasAttribute("aria-labelledby")) {
                overlay.setAttribute("aria-labelledby", heading.id);
            }
        }
        if (!overlay.hasAttribute("aria-hidden")) {
            overlay.setAttribute("aria-hidden", "true");
        }
    });

    document.addEventListener("keydown", event => {
        const openDialog = $(".modal-overlay.show");
        if (!openDialog) return;

        if (event.key === "Escape") {
            event.preventDefault();
            openDialog.querySelector(".close-btn")?.click();
            if (openDialog.id === "confirmDialog") closeConfirm();
            return;
        }

        if (event.key !== "Tab") return;

        const focusable = [...openDialog.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )].filter(element => element.offsetParent !== null);

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    });

    const observer = new MutationObserver(() => {
        $$(".modal-overlay").forEach(overlay => {
            const open = overlay.classList.contains("show");
            if (open && !modalFocusReturn.has(overlay)) {
                modalFocusReturn.set(overlay, document.activeElement);
            }
            if (!open && overlay.contains(document.activeElement)) {
                document.activeElement.blur();
            }
            overlay.setAttribute("aria-hidden", open ? "false" : "true");
            if (!open && modalFocusReturn.has(overlay)) {
                const trigger = modalFocusReturn.get(overlay);
                modalFocusReturn.delete(overlay);
                if (trigger && trigger.isConnected) trigger.focus();
            }
        });
    });

    observer.observe(document.body, {
        subtree: true,
        attributes: true,
        attributeFilter: ["class"]
    });
}

// CATEGORY BUDGET DATA VALIDATION
function sanitizeCategoryBudgets(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return {};
    }

    const cleanBudgets = {};

    expenseCategories.forEach(category => {
        const amount = Number(value[category]);

        if (isValidAmount(amount)) {
            cleanBudgets[category] = amount;
        }
    });

    return cleanBudgets;
}

// APP DATA
let transactions = loadJSON(STORAGE_KEY, defaultTransactions);

let settings = {
    ...defaultSettings,
    ...loadJSON(SETTINGS_KEY, {})
};

settings.categoryBudgets = sanitizeCategoryBudgets(
    settings.categoryBudgets
);

// Multiple savings goals: migrate the previous single goal without losing data.
if (!Array.isArray(settings.savingsGoals)) {
    settings.savingsGoals = [{
        id: `goal-${Date.now()}`,
        name: settings.goalName || defaultSettings.goalName,
        target: Number(settings.goalTarget) || defaultSettings.goalTarget,
        saved: Number(settings.goalSaved) || 0,
        deadline: "",
        color: "purple",
        createdAt: getLocalDate()
    }];
}

settings.savingsGoals = settings.savingsGoals
    .filter(goal => goal && typeof goal === "object")
    .map((goal, index) => ({
        id: String(goal.id || `goal-${Date.now()}-${index}`),
        name: String(goal.name || "Savings Goal").slice(0, 60),
        target: isValidAmount(goal.target) ? Number(goal.target) : 1,
        saved: isValidAmount(goal.saved) ? Number(goal.saved) : 0,
        deadline: isValidDate(goal.deadline) ? goal.deadline : "",
        color: ["purple", "green", "blue", "orange", "pink"].includes(goal.color) ? goal.color : "purple",
        createdAt: isValidDate(goal.createdAt) ? goal.createdAt : getLocalDate()
    }))
    .slice(0, 50);

function syncLegacyPrimaryGoal() {
    const primary = settings.savingsGoals[0];
    if (!primary) {
        settings.goalName = "Savings Goals";
        settings.goalTarget = 1;
        settings.goalSaved = 0;
        return;
    }
    settings.goalName = primary.name;
    settings.goalTarget = primary.target;
    settings.goalSaved = primary.saved;
}

syncLegacyPrimaryGoal();

let recurringTransactions = loadJSON(RECURRING_KEY, []);
let editingTransactionId = null;

if (!Array.isArray(transactions)) transactions = [];
if (!Array.isArray(recurringTransactions)) recurringTransactions = [];

transactions = transactions
    .filter(item => item && typeof item === "object")
    .map((item, index) => ({
        id: item.id !== undefined && item.id !== null
            ? item.id
            : `recovered-${index}-${Date.now()}`,
        title: String(item.title || "Untitled transaction").slice(0, 60),
        amount: isValidAmount(item.amount) ? Number(item.amount) : 0,
        type: ["income", "expense"].includes(item.type) ? item.type : "expense",
        category: allowedCategories.includes(item.category) ? item.category : "Other",
        date: isValidDate(item.date) ? item.date : getLocalDate()
    }))
    .filter(item => item.amount > 0)
    .slice(0, MAX_IMPORT_ROWS);

function saveTransactions() {
    return saveJSON(STORAGE_KEY, transactions, "Unable to save transactions.");
}

function saveSettings() {
    return saveJSON(SETTINGS_KEY, settings, "Unable to save settings.");
}

function saveRecurringTransactions() {
    return saveJSON(RECURRING_KEY, recurringTransactions, "Unable to save recurring schedules.");
}

// TOAST AND REFRESH
function refreshApp() {
    updateDashboard();
    renderTransactions();
    renderCharts();
    renderRecurringTransactions();
    renderCategoryBudgets();
}

// DASHBOARD
function getCurrentMonthTransactions() {
    const now = new Date();

    return transactions.filter(item => {
        const date = new Date(item.date + "T00:00:00");
        return date.getMonth() === now.getMonth() &&
            date.getFullYear() === now.getFullYear();
    });
}

function calculateTotals(items) {
    const income = items
        .filter(item => item.type === "income")
        .reduce((sum, item) => sum + Number(item.amount), 0);

    const expenses = items
        .filter(item => item.type === "expense")
        .reduce((sum, item) => sum + Number(item.amount), 0);

    return {
        income,
        expenses,
        balance: income - expenses,
        savings: income - expenses
    };
}

function getTotals() {
    return calculateTotals(transactions);
}

function updateDashboard() {
    const totals = getTotals();

    $("#totalBalance").textContent = formatMoney(totals.balance);
    $("#totalIncome").textContent = formatMoney(totals.income);
    $("#totalExpenses").textContent = formatMoney(totals.expenses);
    $("#totalSavings").textContent = formatMoney(totals.savings);

    updateBudget();
    updateGoal();
}

// TRANSACTION DISPLAY
let transactionSortBy = "date";
let transactionSortDirection = "desc";
let transactionPage = 1;
let transactionPageSize = 10;

function updateTransactionSortControls() {
    $$("[data-sort]").forEach(button => {
        const active = button.dataset.sort === transactionSortBy;
        const direction = active ? transactionSortDirection : null;
        const header = button.closest("th");
        const icon = button.querySelector("i");

        if (header) header.setAttribute("aria-sort", direction || "none");
        button.setAttribute(
            "aria-label",
            `Sort by ${button.dataset.sort === "title" ? "transaction" : button.dataset.sort}${direction ? `, ${direction === "asc" ? "ascending" : "descending"}` : ""}`
        );

        if (icon) {
            icon.className = `fa-solid ${direction === "asc" ? "fa-sort-up" : direction === "desc" ? "fa-sort-down" : "fa-sort"}`;
        }
    });
}

function renderTransactions() {
    const tbody = $("#transactionList");
    const searchInput = $("#searchInput");
    const filterInput = $("#filterType");

    if (!tbody || !searchInput || !filterInput) return;

    const result = financeUtils.filterSortPaginateTransactions(transactions, {
        search: searchInput.value,
        type: filterInput.value,
        sortBy: transactionSortBy,
        sortDirection: transactionSortDirection,
        page: transactionPage,
        pageSize: transactionPageSize
    });
    transactionPage = result.page;
    tbody.replaceChildren();

    const emptyState = $("#emptyState");
    if (emptyState) emptyState.hidden = result.totalItems > 0;

    result.items.forEach(item => {
        const row = document.createElement("tr");

        const nameCell = document.createElement("td");
        const nameWrapper = document.createElement("div");
        nameWrapper.className = "transaction-name";

        const icon = document.createElement("div");
        icon.className = "transaction-icon";

        const iconElement = document.createElement("i");
        iconElement.className = `fa-solid ${categoryIcons[item.category] || "fa-wallet"}`;
        icon.appendChild(iconElement);

        const title = document.createElement("span");
        title.textContent = item.title;
        nameWrapper.append(icon, title);
        nameCell.appendChild(nameWrapper);

        const categoryCell = document.createElement("td");
        categoryCell.textContent = item.category;

        const dateCell = document.createElement("td");
        dateCell.textContent = formatDate(item.date);

        const typeCell = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = `type-badge ${item.type === "income" ? "income-badge" : "expense-badge"}`;
        badge.textContent = item.type === "income" ? "Income" : "Expense";
        typeCell.appendChild(badge);

        const amountCell = document.createElement("td");
        amountCell.className = item.type === "income" ? "amount-income" : "amount-expense";
        amountCell.textContent = `${item.type === "income" ? "+ " : "- "}${formatMoney(item.amount)}`;

        const actionCell = document.createElement("td");
        const actions = document.createElement("div");
        actions.className = "transaction-actions";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "edit-btn";
        editButton.title = `Edit ${item.title}`;
        editButton.setAttribute("aria-label", `Edit ${item.title}`);
        editButton.innerHTML = '<i class="fa-solid fa-pen-to-square"></i>';
        editButton.addEventListener("click", () => openEditModal(item.id));

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-btn";
        deleteButton.title = `Delete ${item.title}`;
        deleteButton.setAttribute("aria-label", `Delete ${item.title}`);
        deleteButton.innerHTML = '<i class="fa-solid fa-trash"></i>';
        deleteButton.addEventListener("click", () => deleteTransaction(item.id));

        actions.append(editButton, deleteButton);
        actionCell.appendChild(actions);

        row.append(nameCell, categoryCell, dateCell, typeCell, amountCell, actionCell);
        tbody.appendChild(row);
    });

    const pageStatus = $("#transactionPageStatus");
    const previousButton = $("#previousTransactionPage");
    const nextButton = $("#nextTransactionPage");
    if (pageStatus) {
        const firstItem = result.totalItems ? (result.page - 1) * result.pageSize + 1 : 0;
        const lastItem = Math.min(result.page * result.pageSize, result.totalItems);
        pageStatus.textContent = result.totalItems
            ? `Showing ${firstItem}-${lastItem} of ${result.totalItems} transactions`
            : "No transactions to display";
    }
    if (previousButton) previousButton.disabled = result.page <= 1;
    if (nextButton) nextButton.disabled = result.page >= result.totalPages;

    updateTransactionSortControls();
}

// TRANSACTION MODAL
function setTransactionModalMode(mode) {
    const heading = $("#transactionModal .modal-header h2");
    const description = $("#transactionModal .modal-header p");
    const submit = $("#transactionForm button[type='submit']");

    if (!heading || !description || !submit) return;

    const editing = mode === "edit";

    heading.textContent = editing ? "Edit Transaction" : "Add Transaction";
    description.textContent = editing
        ? "Update your financial details below."
        : "Enter your financial details below.";

    submit.innerHTML = `<i class="fa-solid fa-check"></i> ${editing ? "Update" : "Save"} Transaction`;
}

function openModal() {
    editingTransactionId = null;
    $("#transactionForm").reset();

    setTransactionModalMode("add");
    $("#transactionDate").value = getLocalDate();
    $("#transactionModal").classList.add("show");

    setTimeout(() => $("#transactionTitle").focus(), 100);
}

function openEditModal(id) {
    const item = transactions.find(transaction => transaction.id === id);

    if (!item) {
        showToast("Transaction not found.");
        return;
    }

    editingTransactionId = id;

    $("#transactionTitle").value = item.title;
    $("#transactionAmount").value = item.amount;
    $("#transactionType").value = item.type;
    $("#transactionCategory").value = item.category;
    $("#transactionDate").value = item.date;

    setTransactionModalMode("edit");
    $("#transactionModal").classList.add("show");

    setTimeout(() => $("#transactionTitle").focus(), 100);
}

function closeModal() {
    $("#transactionModal").classList.remove("show");
    $("#transactionForm").reset();
    editingTransactionId = null;
    setTransactionModalMode("add");
}

// ADD / EDIT TRANSACTION
function addTransaction(event) {
    event.preventDefault();

    const data = {
        title: $("#transactionTitle").value.trim(),
        amount: Number($("#transactionAmount").value),
        type: $("#transactionType").value,
        category: $("#transactionCategory").value,
        date: $("#transactionDate").value
    };

    if (!data.title || data.title.length > 60) {
        showToast("Enter a transaction name (maximum 60 characters).");
        return;
    }

    if (!isValidAmount(data.amount)) {
        showToast("Please enter a valid amount.");
        return;
    }

    if (!["income", "expense"].includes(data.type)) {
        showToast("Please select Income or Expense.");
        return;
    }

    if (!allowedCategories.includes(data.category) || !isValidDate(data.date)) {
        showToast("Please complete all transaction details.");
        return;
    }

    if (data.date > getLocalDate()) {
        showToast("Future dates are not allowed.");
        return;
    }

    if (editingTransactionId !== null) {
        const index = transactions.findIndex(item => item.id === editingTransactionId);

        if (index === -1) {
            showToast("Transaction not found.");
            closeModal();
            return;
        }

        const previous = transactions[index];
        transactions[index] = { ...previous, ...data };

        if (!saveTransactions()) {
            transactions[index] = previous;
            return;
        }

        refreshApp();
        transactionPage = 1;
        renderTransactions();
        closeModal();
        showToast("Transaction updated successfully!");
        return;
    }

    const newItem = { id: Date.now(), ...data };
    transactions.push(newItem);

    if (!saveTransactions()) {
        transactions.pop();
        return;
    }

    refreshApp();
    transactionPage = 1;
    renderTransactions();
    closeModal();
    showToast(data.type === "income" ? "Income added successfully!" : "Expense added successfully!");
}

function deleteTransaction(id) {
    openConfirm("Are you sure you want to delete this transaction?", () => {
        const previous = transactions;
        transactions = transactions.filter(item => item.id !== id);

        if (!saveTransactions()) {
            transactions = previous;
            return;
        }

        refreshApp();
        showToast("Transaction deleted successfully.");
    });
}

// TRANSACTION EVENTS
function setupTransactionControls() {
    $("#addTransactionBtn")?.addEventListener("click", openModal);
    $("#closeModal")?.addEventListener("click", closeModal);
    $("#transactionForm")?.addEventListener("submit", addTransaction);

    $("#transactionModal")?.addEventListener("click", event => {
        if (event.target === $("#transactionModal")) closeModal();
    });

    $("#searchInput")?.addEventListener("input", () => {
        transactionPage = 1;
        renderTransactions();
    });
    $("#filterType")?.addEventListener("change", () => {
        transactionPage = 1;
        renderTransactions();
    });

    $$("[data-sort]").forEach(button => {
        button.addEventListener("click", () => {
            if (button.dataset.sort === transactionSortBy) {
                transactionSortDirection = transactionSortDirection === "asc" ? "desc" : "asc";
            } else {
                transactionSortBy = button.dataset.sort;
                transactionSortDirection = transactionSortBy === "date" ? "desc" : "asc";
            }
            transactionPage = 1;
            renderTransactions();
        });
    });

    $("#previousTransactionPage")?.addEventListener("click", () => {
        transactionPage = Math.max(1, transactionPage - 1);
        renderTransactions();
    });
    $("#nextTransactionPage")?.addEventListener("click", () => {
        transactionPage += 1;
        renderTransactions();
    });
    $("#transactionPageSize")?.addEventListener("change", event => {
        transactionPageSize = Number(event.target.value) || 10;
        transactionPage = 1;
        renderTransactions();
    });

    $("#viewAllBtn")?.addEventListener("click", () => {
        $("#searchInput").value = "";
        $("#filterType").value = "all";
        transactionPage = 1;
        renderTransactions();
    });
}

// =========================================
// OVERALL MONTHLY BUDGET
// =========================================

function updateBudget() {
    const expenses = getTotals().expenses;
    const budget = Number(settings.budget) || 0;
    const percentage = budget > 0 ? expenses / budget * 100 : 0;

    $("#budgetSpent").textContent = formatMoney(expenses);
    $("#budgetTotal").textContent = `of ${formatMoney(budget)}`;
    $("#budgetProgress").style.width = `${Math.min(percentage, 100)}%`;
    $("#budgetProgress").style.background = percentage > 100 ? "#f16b78" : "";

    $("#budgetCaption").textContent = percentage > 100
        ? `Budget exceeded by ${formatMoney(expenses - budget)}`
        : `${Math.round(percentage)}% of your monthly budget used`;
}

function setupBudget() {
    $("#editBudgetBtn")?.addEventListener("click", () => {
        $("#budgetInput").value = settings.budget;
        $("#budgetModal").classList.add("show");
    });

    $("#closeBudgetModal")?.addEventListener("click", () => {
        $("#budgetModal").classList.remove("show");
    });

    $("#budgetForm")?.addEventListener("submit", event => {
        event.preventDefault();

        const amount = Number($("#budgetInput").value);

        if (!isValidAmount(amount)) {
            showToast("Enter a valid budget amount.");
            return;
        }

        const previous = settings.budget;
        settings.budget = amount;

        if (!saveSettings()) {
            settings.budget = previous;
            return;
        }

        updateBudget();
        $("#budgetModal").classList.remove("show");
        showToast("Budget updated!");
    });
}

// =========================================
// CATEGORY-WISE BUDGET TRACKER
// =========================================

function getCategoryExpenseTotals() {
    const totals = {};

    expenseCategories.forEach(category => {
        totals[category] = 0;
    });

    getCurrentMonthTransactions()
        .filter(item => item.type === "expense")
        .forEach(item => {
            if (expenseCategories.includes(item.category)) {
                totals[item.category] += Number(item.amount) || 0;
            }
        });

    return totals;
}

function renderCategoryBudgets() {
    const list = $("#categoryBudgetList");
    if (!list) return;

    list.innerHTML = "";

    const budgets = sanitizeCategoryBudgets(settings.categoryBudgets);
    settings.categoryBudgets = budgets;

    const categories = Object.keys(budgets);
    const spentTotals = getCategoryExpenseTotals();

    if (!categories.length) {
        const empty = document.createElement("div");
        empty.className = "category-budget-empty";

        const icon = document.createElement("i");
        icon.className = "fa-solid fa-chart-pie";

        const message = document.createElement("p");
        message.textContent = "No category budgets yet. Add a budget to start tracking your spending.";

        empty.append(icon, message);
        list.appendChild(empty);
        return;
    }

    categories.sort((a, b) => a.localeCompare(b));

    categories.forEach(category => {
        const budget = budgets[category];
        const spent = spentTotals[category] || 0;
        const remaining = budget - spent;
        const percentage = budget > 0 ? (spent / budget) * 100 : 0;
        const exceeded = spent > budget;

        const card = document.createElement("article");
        card.className = `category-budget-card${exceeded ? " budget-exceeded" : ""}`;

        // Card header
        const header = document.createElement("div");
        header.className = "category-budget-header";

        const categoryInfo = document.createElement("div");
        categoryInfo.className = "category-budget-info";

        const icon = document.createElement("div");
        icon.className = "category-budget-icon";

        const iconElement = document.createElement("i");
        iconElement.className = `fa-solid ${categoryIcons[category] || "fa-wallet"}`;
        icon.appendChild(iconElement);

        const name = document.createElement("strong");
        name.textContent = category;

        categoryInfo.append(icon, name);

        const actions = document.createElement("div");
        actions.className = "category-budget-actions";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "category-budget-edit";
        editButton.title = `Edit ${category} budget`;
        editButton.setAttribute("aria-label", `Edit ${category} budget`);
        editButton.innerHTML = '<i class="fa-solid fa-pen"></i>';
        editButton.addEventListener("click", () => {
            openCategoryBudgetModal(category);
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "category-budget-delete";
        deleteButton.title = `Delete ${category} budget`;
        deleteButton.setAttribute("aria-label", `Delete ${category} budget`);
        deleteButton.innerHTML = '<i class="fa-solid fa-trash"></i>';
        deleteButton.addEventListener("click", () => {
            deleteCategoryBudget(category);
        });

        actions.append(editButton, deleteButton);
        header.append(categoryInfo, actions);

        // Amount details
        const amounts = document.createElement("div");
        amounts.className = "category-budget-amounts";

        const spentBlock = document.createElement("div");
        const spentLabel = document.createElement("span");
        spentLabel.textContent = "Spent";

        const spentValue = document.createElement("strong");
        spentValue.textContent = formatMoney(spent);

        spentBlock.append(spentLabel, spentValue);

        const budgetBlock = document.createElement("div");
        const budgetLabel = document.createElement("span");
        budgetLabel.textContent = "Monthly limit";

        const budgetValue = document.createElement("strong");
        budgetValue.textContent = formatMoney(budget);

        budgetBlock.append(budgetLabel, budgetValue);

        amounts.append(spentBlock, budgetBlock);

        // Progress bar
        const progressTrack = document.createElement("div");
        progressTrack.className = "category-budget-track";

        const progressBar = document.createElement("div");
        progressBar.className = "category-budget-fill";
        progressBar.style.width = `${Math.min(percentage, 100)}%`;

        if (exceeded) {
            progressBar.classList.add("exceeded");
        }

        progressTrack.appendChild(progressBar);

        // Remaining amount
        const footer = document.createElement("div");
        footer.className = "category-budget-footer";

        const remainingText = document.createElement("span");
        remainingText.className = exceeded
            ? "category-budget-warning"
            : "category-budget-remaining";

        remainingText.textContent = exceeded
            ? `Exceeded by ${formatMoney(Math.abs(remaining))}`
            : `${formatMoney(remaining)} remaining`;

        const percentageText = document.createElement("strong");
        percentageText.textContent = `${Math.round(percentage)}%`;

        footer.append(remainingText, percentageText);

        card.append(header, amounts, progressTrack, footer);

        if (exceeded) {
            const warning = document.createElement("p");
            warning.className = "category-budget-warning-message";
            warning.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Monthly category budget exceeded!';
            card.appendChild(warning);
        }

        list.appendChild(card);
    });
}

function openCategoryBudgetModal(category = "") {
    const modal = $("#categoryBudgetModal");
    const form = $("#categoryBudgetForm");
    const select = $("#categoryBudgetCategory");
    const amountInput = $("#categoryBudgetAmount");
    const heading = $("#categoryBudgetModalTitle");

    if (!modal || !form || !select || !amountInput) {
        showToast("Category budget modal is missing from HTML.");
        return;
    }

    form.reset();

    // Ensure only expense categories are available.
    select.innerHTML = "";

    expenseCategories.forEach(item => {
        const option = document.createElement("option");
        option.value = item;
        option.textContent = item;
        select.appendChild(option);
    });

    const editing = Boolean(category);

    if (editing && expenseCategories.includes(category)) {
        select.value = category;
        amountInput.value = settings.categoryBudgets[category] || "";
    } else {
        const firstAvailable = expenseCategories.find(
            item => !settings.categoryBudgets[item]
        );

        select.value = firstAvailable || expenseCategories[0];
        amountInput.value = "";
    }

    if (heading) {
        heading.textContent = editing
            ? "Edit Category Budget"
            : "Add Category Budget";
    }

    modal.classList.add("show");
    setTimeout(() => amountInput.focus(), 100);
}

function closeCategoryBudgetModal() {
    $("#categoryBudgetModal")?.classList.remove("show");
}

function saveCategoryBudget(event) {
    event.preventDefault();

    const category = $("#categoryBudgetCategory")?.value;
    const amount = Number($("#categoryBudgetAmount")?.value);

    if (!expenseCategories.includes(category)) {
        showToast("Please select a valid expense category.");
        return;
    }

    if (!isValidAmount(amount)) {
        showToast("Enter a valid category budget amount.");
        return;
    }

    const previous = { ...settings.categoryBudgets };

    settings.categoryBudgets = {
        ...sanitizeCategoryBudgets(settings.categoryBudgets),
        [category]: amount
    };

    if (!saveSettings()) {
        settings.categoryBudgets = previous;
        return;
    }

    renderCategoryBudgets();
    closeCategoryBudgetModal();
    showToast(`${category} budget saved successfully!`);
}

function deleteCategoryBudget(category) {
    if (!settings.categoryBudgets?.[category]) return;
    openConfirm(
        `Delete the ${category} category budget? Your transactions will not be deleted.`,
        () => {
            const previous = { ...settings.categoryBudgets };
            const updated = { ...settings.categoryBudgets };
            delete updated[category];
            settings.categoryBudgets = updated;

            if (!saveSettings()) {
                settings.categoryBudgets = previous;
                return;
            }

            renderCategoryBudgets();
            showToast(`${category} budget deleted.`);
        }
    );
}

function setupCategoryBudgets() {
    const addButton = $("#addCategoryBudgetBtn");
    const modal = $("#categoryBudgetModal");
    const closeButton = $("#closeCategoryBudgetModal");
    const form = $("#categoryBudgetForm");

    if (!addButton || !modal || !closeButton || !form) {
        console.warn("Category Budget HTML elements are missing.");
        return;
    }

    addButton.addEventListener("click", () => {
        openCategoryBudgetModal();
    });

    closeButton.addEventListener("click", closeCategoryBudgetModal);

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeCategoryBudgetModal();
        }
    });

    form.addEventListener("submit", saveCategoryBudget);

    renderCategoryBudgets();

    console.log("Category-wise Budget Tracker initialized successfully!");
}

// =========================================
// MULTIPLE SAVINGS GOALS
// =========================================

let editingSavingsGoalId = null;

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    })[character]);
}

function renderSavingsGoals() {
    const list = $("#savingsGoalsList");
    if (!list) return;

    const goals = settings.savingsGoals || [];
    if (!goals.length) {
        list.innerHTML = `<div class="savings-goals-empty"><i class="fa-solid fa-piggy-bank"></i><h3>No savings goals yet</h3><p>Create your first goal and track your progress.</p></div>`;
        return;
    }

    list.innerHTML = goals.map(goal => {
        const percentage = goal.target > 0 ? Math.min(100, goal.saved / goal.target * 100) : 0;
        const remaining = Math.max(0, goal.target - goal.saved);
        const completed = goal.saved >= goal.target;
        const deadlineText = goal.deadline
            ? new Date(goal.deadline + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
            : "No deadline";
        return `<article class="savings-goal-card goal-${goal.color}" data-goal-id="${escapeHTML(goal.id)}">
            <div class="savings-goal-card-top">
                <div class="savings-goal-icon"><i class="fa-solid fa-bullseye"></i></div>
            </div>
            <h3>${escapeHTML(goal.name)}</h3>
            <div class="savings-goal-actions">
                <button type="button" class="goal-action-btn" data-goal-action="add" data-goal-id="${escapeHTML(goal.id)}" title="Add savings to ${escapeHTML(goal.name)}" aria-label="Add savings to ${escapeHTML(goal.name)}"><i class="fa-solid fa-plus" aria-hidden="true"></i><span>Add</span></button>
                <button type="button" class="goal-action-btn" data-goal-action="edit" data-goal-id="${escapeHTML(goal.id)}" title="Edit ${escapeHTML(goal.name)}" aria-label="Edit ${escapeHTML(goal.name)}"><i class="fa-solid fa-pen" aria-hidden="true"></i><span>Edit</span></button>
                <button type="button" class="goal-action-btn danger" data-goal-action="delete" data-goal-id="${escapeHTML(goal.id)}" title="Delete ${escapeHTML(goal.name)}" aria-label="Delete ${escapeHTML(goal.name)}"><i class="fa-solid fa-trash" aria-hidden="true"></i><span>Delete</span></button>
            </div>
            <div class="savings-goal-amounts"><strong>${formatMoney(goal.saved)}</strong><span>of ${formatMoney(goal.target)}</span></div>
            <div class="savings-goal-track"><div class="savings-goal-fill" style="width:${percentage}%"></div></div>
            <div class="savings-goal-meta"><span>${percentage.toFixed(1)}% completed</span><span>${completed ? "Goal reached" : `${formatMoney(remaining)} left`}</span></div>
            <p class="savings-goal-deadline"><i class="fa-regular fa-calendar"></i> ${deadlineText}</p>
        </article>`;
    }).join("");
}

function updateGoal() {
    syncLegacyPrimaryGoal();
    renderSavingsGoals();

    // Keep legacy dashboard/insight references working with the first goal.
    const primary = settings.savingsGoals[0];
    if (!primary) return;
    const percentage = primary.target > 0 ? primary.saved / primary.target * 100 : 0;
    if ($("#goalName")) $("#goalName").textContent = primary.name;
    if ($("#goalAmount")) $("#goalAmount").textContent = `${formatMoney(primary.saved)} saved of ${formatMoney(primary.target)}`;
    if ($("#goalProgress")) $("#goalProgress").style.width = `${Math.min(percentage, 100)}%`;
    if ($("#goalCaption")) $("#goalCaption").textContent = `${Math.round(percentage)}% completed`;
}

function openSavingsGoalModal(goal = null, addAmount = false) {
    editingSavingsGoalId = goal ? goal.id : null;
    const form = $("#goalForm");
    $("#goalModalTitle").textContent = addAmount ? "Add Savings" : goal ? "Edit Savings Goal" : "Create Savings Goal";
    const description = $("#goalModal .modal-header p");
    if (description) {
        description.textContent = addAmount
            ? "Add a contribution to this savings goal."
            : "Set your savings target and track your progress.";
    }
    $("#goalNameInput").value = goal?.name || "";
    $("#goalTargetInput").value = goal?.target ?? "";
    $("#goalSavedInput").value = addAmount ? "" : (goal?.saved ?? 0);
    $("#goalDeadlineInput").value = goal?.deadline || "";
    $("#goalSavedInput").required = !addAmount;
    $("#goalSavedInput").placeholder = addAmount ? "Amount to add" : "Amount already saved";
    form.dataset.addAmount = addAmount ? "true" : "false";
    form.classList.toggle("goal-contribution-mode", addAmount);
    $("#goalNameInput").disabled = addAmount;
    $("#goalTargetInput").disabled = addAmount;
    $("#goalDeadlineInput").disabled = addAmount;
    if ($("#goalSubmitText")) {
        $("#goalSubmitText").textContent = addAmount ? "Add Savings" : goal ? "Update Goal" : "Create Goal";
    }
    $("#goalModal").classList.add("show");
    setTimeout(() => {
        (addAmount ? $("#goalSavedInput") : $("#goalNameInput"))?.focus();
    }, 50);
}

function closeSavingsGoalModal() {
    $("#goalModal")?.classList.remove("show");
    $("#goalForm")?.reset();
    if ($("#goalSavedInput")) $("#goalSavedInput").required = true;
    ["goalNameInput", "goalTargetInput", "goalDeadlineInput"].forEach(id => {
        if ($(`#${id}`)) $(`#${id}`).disabled = false;
    });
    if ($("#goalForm")) $("#goalForm").dataset.addAmount = "false";
    $("#goalForm")?.classList.remove("goal-contribution-mode");
    if ($("#goalSubmitText")) $("#goalSubmitText").textContent = "Save Goal";
    editingSavingsGoalId = null;
}

function setupGoal() {
    $("#addSavingsGoalBtn")?.addEventListener("click", () => openSavingsGoalModal());

    // Keep the old Edit Goal button working if it remains in the HTML.
    $("#editGoalBtn")?.addEventListener("click", () => {
        const primary = settings.savingsGoals[0];
        if (primary) openSavingsGoalModal(primary);
        else openSavingsGoalModal();
    });

    $("#closeGoalModal")?.addEventListener("click", closeSavingsGoalModal);
    $("#goalModal")?.addEventListener("click", event => {
        if (event.target === $("#goalModal")) closeSavingsGoalModal();
    });

    $("#savingsGoalsList")?.addEventListener("click", event => {
        const button = event.target.closest("[data-goal-action]");
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        const goal = settings.savingsGoals.find(item => item.id === button.dataset.goalId);
        if (!goal) return;

        if (button.dataset.goalAction === "edit") {
            openSavingsGoalModal(goal);
        } else if (button.dataset.goalAction === "add") {
            openSavingsGoalModal(goal, true);
        } else if (button.dataset.goalAction === "delete") {
            openConfirm(`Delete the savings goal "${goal.name}"?`, () => {
                const previous = settings.savingsGoals;
                settings.savingsGoals = previous.filter(item => item.id !== goal.id);
                syncLegacyPrimaryGoal();
                if (!saveSettings()) { settings.savingsGoals = previous; syncLegacyPrimaryGoal(); return; }
                updateGoal();
                showToast("Savings goal deleted.");
            });
        }
    });

    $("#goalForm")?.addEventListener("submit", event => {
        event.preventDefault();
        const name = $("#goalNameInput").value.trim();
        const target = Number($("#goalTargetInput").value);
        const savedInput = Number($("#goalSavedInput").value);
        const deadline = $("#goalDeadlineInput").value;
        const isAddAmount = $("#goalForm").dataset.addAmount === "true";

        if (!name || name.length > 60 || !isValidAmount(target) ||
            (!isAddAmount && (!Number.isFinite(savedInput) || savedInput < 0 || savedInput > MAX_AMOUNT)) ||
            (isAddAmount && (!isValidAmount(savedInput))) ||
            (deadline && !isValidDate(deadline))) {
            showToast("Enter valid savings goal details.");
            return;
        }

        const previous = JSON.parse(JSON.stringify(settings.savingsGoals));
        const existing = editingSavingsGoalId
            ? settings.savingsGoals.find(goal => goal.id === editingSavingsGoalId)
            : null;

        if (isAddAmount && existing) {
            existing.saved = Math.min(MAX_AMOUNT, existing.saved + savedInput);
        } else if (existing) {
            Object.assign(existing, { name, target, saved: savedInput, deadline });
        } else {
            if (settings.savingsGoals.length >= 50) {
                showToast("You can create up to 50 savings goals.");
                return;
            }
            settings.savingsGoals.push({
                id: `goal-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
                name, target, saved: savedInput, deadline, color: ["purple", "green", "blue", "orange", "pink"][settings.savingsGoals.length % 5],
                createdAt: getLocalDate()
            });
        }

        syncLegacyPrimaryGoal();
        if (!saveSettings()) {
            settings.savingsGoals = previous;
            syncLegacyPrimaryGoal();
            return;
        }

        updateGoal();
        closeSavingsGoalModal();
        showToast(isAddAmount ? "Savings added successfully!" : existing ? "Savings goal updated!" : "Savings goal created!");
    });

    updateGoal();
}

// =========================================
// ANALYTICS AND CHARTS
// =========================================

let overviewChart = null;
let expenseChart = null;
let analyticsStart = "";
let analyticsEnd = "";

const chartColors = [
    "#7660df", "#19b991", "#4599e9", "#f0a44c",
    "#ed7186", "#8c96aa", "#d17be5", "#e2bd4b", "#54b8c5"
];

function getAnalyticsTransactions() {
    return transactions.filter(item =>
        item.date >= analyticsStart && item.date <= analyticsEnd
    );
}

function updateAnalyticsSummary(items) {
    const { income, expenses, balance } = calculateTotals(items);

    $("#analyticsIncome").textContent = formatMoney(income);
    $("#analyticsExpenses").textContent = formatMoney(expenses);
    $("#analyticsSavings").textContent = formatMoney(balance);
    $("#analyticsCount").textContent = items.length;

    $("#analyticsSavings").style.color =
        balance >= 0 ? "var(--green)" : "var(--red)";

    $("#analyticsRangeNote").textContent =
        `Showing ${formatDate(analyticsStart)} to ${formatDate(analyticsEnd)} · ${items.length} transaction(s)`;
}

function getAnalyticsChartData(items) {
    const start = new Date(analyticsStart + "T00:00:00");
    const end = new Date(analyticsEnd + "T00:00:00");
    const days = Math.round((end - start) / 86400000);
    const daily = days <= 45;
    const groups = {};

    items.forEach(item => {
        const date = new Date(item.date + "T00:00:00");
        const key = daily ? item.date : item.date.slice(0, 7);

        const label = date.toLocaleDateString("en-IN", daily
            ? { day: "2-digit", month: "short" }
            : { month: "short", year: "2-digit" }
        );

        groups[key] ??= { label, income: 0, expense: 0 };
        groups[key][item.type] += Number(item.amount);
    });

    const keys = Object.keys(groups).sort();

    return {
        labels: keys.map(key => groups[key].label),
        income: keys.map(key => groups[key].income),
        expenses: keys.map(key => groups[key].expense)
    };
}

function renderCharts() {
    if (typeof Chart === "undefined") {
        console.warn("Chart.js could not be loaded.");
        return;
    }

    const overviewCanvas = $("#overviewChart");
    const expenseCanvas = $("#expenseChart");

    if (!overviewCanvas || !expenseCanvas) return;

    const items = getAnalyticsTransactions();
    const data = getAnalyticsChartData(items);

    updateAnalyticsSummary(items);

    $("#overviewPeriodTag").textContent =
        `${formatDate(analyticsStart)} - ${formatDate(analyticsEnd)}`;

    overviewChart?.destroy();
    expenseChart?.destroy();

    overviewChart = new Chart(overviewCanvas, {
        type: "bar",
        data: {
            labels: data.labels.length ? data.labels : ["No data"],
            datasets: [
                {
                    label: "Income",
                    data: data.income.length ? data.income : [0],
                    backgroundColor: "#7863df",
                    borderRadius: 5,
                    barPercentage: 0.65
                },
                {
                    label: "Expenses",
                    data: data.expenses.length ? data.expenses : [0],
                    backgroundColor: "#19b991",
                    borderRadius: 5,
                    barPercentage: 0.65
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        usePointStyle: true,
                        boxWidth: 7,
                        font: { size: 10 }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: context =>
                            `${context.dataset.label}: ${formatMoney(context.raw)}`
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: "rgba(150,150,170,.12)" },
                    ticks: {
                        callback: value =>
                            "₹" + Number(value).toLocaleString("en-IN")
                    }
                },
                x: { grid: { display: false } }
            }
        }
    });

    const categories = {};

    items.filter(item => item.type === "expense").forEach(item => {
        categories[item.category] =
            (categories[item.category] || 0) + Number(item.amount);
    });

    const labels = Object.keys(categories);
    const values = Object.values(categories);

    expenseChart = new Chart(expenseCanvas, {
        type: "doughnut",
        data: {
            labels: labels.length ? labels : ["No expenses"],
            datasets: [{
                data: values.length ? values : [1],
                backgroundColor: values.length
                    ? labels.map((_, i) => chartColors[i % chartColors.length])
                    : ["#e9eaf0"],
                borderWidth: 0,
                hoverOffset: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "72%",
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: context =>
                            `${context.label}: ${formatMoney(context.raw)}`
                    }
                }
            }
        }
    });

    const legend = $("#categoryLegend");
    if (!legend) return;

    legend.innerHTML = "";

    labels.forEach((label, index) => {
        const item = document.createElement("div");
        item.className = "legend-item";

        const dot = document.createElement("span");
        dot.className = "legend-dot";
        dot.style.background = chartColors[index % chartColors.length];

        const text = document.createElement("span");
        text.textContent = `${label} · ${formatMoney(values[index])}`;

        item.append(dot, text);
        legend.appendChild(item);
    });

    if (!labels.length) {
        const empty = document.createElement("span");
        empty.className = "legend-item";
        empty.textContent = "No expenses in this date range";
        legend.appendChild(empty);
    }
}

// ANALYTICS FILTERS
function setAnalyticsRange(days) {
    analyticsEnd = getLocalDate();
    analyticsStart = getDateOffset(days);

    $("#analyticsStartDate").value = analyticsStart;
    $("#analyticsEndDate").value = analyticsEnd;

    $$(".range-btn").forEach(button => {
        button.classList.toggle("active", Number(button.dataset.range) === days);
    });

    renderCharts();
}

function setupAnalytics() {
    const startInput = $("#analyticsStartDate");
    const endInput = $("#analyticsEndDate");
    const applyButton = $("#applyAnalyticsBtn");
    const resetButton = $("#resetAnalyticsBtn");

    if (!startInput || !endInput || !applyButton || !resetButton) {
        console.warn("Analytics HTML elements are missing.");
        return;
    }

    analyticsEnd = getLocalDate();
    analyticsStart = getDateOffset(180);

    startInput.value = analyticsStart;
    endInput.value = analyticsEnd;

    $$(".range-btn").forEach(button => {
        button.addEventListener("click", () => {
            const days = Number(button.dataset.range);
            if (Number.isFinite(days) && days > 0) setAnalyticsRange(days);
        });
    });

    applyButton.addEventListener("click", () => {
        const start = startInput.value;
        const end = endInput.value;

        if (!start || !end || !isValidDate(start) || !isValidDate(end)) {
            showToast("Please select valid dates.");
            return;
        }

        if (start > end) {
            showToast("Start date cannot be after end date.");
            return;
        }

        if (end > getLocalDate()) {
            showToast("Future dates are not allowed.");
            return;
        }

        analyticsStart = start;
        analyticsEnd = end;

        $$(".range-btn").forEach(button =>
            button.classList.remove("active")
        );

        renderCharts();
        showToast("Analytics updated successfully!");
    });

    resetButton.addEventListener("click", () => {
        setAnalyticsRange(180);
        showToast("Analytics range reset.");
    });
}

// =========================================
// CSV IMPORT AND EXPORT
// =========================================

// CSV ESCAPING
function escapeCSV(value) {
    let text = String(value ?? "");

    // Protect against spreadsheet formula injection.
    if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;

    return `"${text.replace(/"/g, '""')}"`;
}

// CSV DOWNLOAD
function downloadCSV(filename, rows) {
    try {
        if (!Array.isArray(rows) || !rows.length) {
            showToast("No CSV data available.");
            return false;
        }

        const content = rows
            .map(row => row.map(escapeCSV).join(","))
            .join("\r\n");

        const blob = new Blob(["\uFEFF" + content], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = filename;
        link.style.display = "none";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 2000);
        return true;

    } catch (error) {
        console.error("CSV download error:", error);
        showToast("CSV download failed. Please try again.");
        return false;
    }
}

// EXPORT TRANSACTIONS
function exportTransactionsCSV() {
    if (!transactions.length) {
        showToast("No transactions available to export.");
        return;
    }

    const rows = [
        ["title", "amount", "type", "category", "date"],
        ...transactions.map(item => [
            item.title, item.amount, item.type, item.category, item.date
        ])
    ];

    if (downloadCSV(`finova-transactions-${getLocalDate()}.csv`, rows)) {
        showToast(`${transactions.length} transactions exported!`);
    }
}

// DOWNLOAD TEMPLATE
function downloadCSVTemplate() {
    const rows = [
        ["title", "amount", "type", "category", "date"],
        ["Monthly Salary", "45000", "income", "Salary", getLocalDate()],
        ["Grocery Shopping", "2500", "expense", "Food", getLocalDate()]
    ];

    if (downloadCSV("finova-import-template.csv", rows)) {
        showToast("CSV template downloaded!");
    }
}

// CSV PARSER
function parseCSV(text) {
    const rows = [];
    let row = [];
    let value = "";
    let insideQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        const next = text[i + 1];

        if (char === '"') {
            if (insideQuotes && next === '"') {
                value += '"';
                i++;
            } else {
                insideQuotes = !insideQuotes;
            }
        } else if (char === "," && !insideQuotes) {
            row.push(value);
            value = "";
        } else if ((char === "\n" || char === "\r") && !insideQuotes) {
            if (char === "\r" && next === "\n") i++;

            row.push(value);

            if (row.some(cell => cell.trim())) rows.push(row);

            row = [];
            value = "";
        } else {
            value += char;
        }
    }

    if (insideQuotes) throw new Error("CSV contains an unclosed quotation mark.");

    if (value !== "" || row.length) {
        row.push(value);
        if (row.some(cell => cell.trim())) rows.push(row);
    }

    return rows;
}

// IMPORT VALIDATION
function getTransactionKey(item) {
    return [
        String(item.title || "").trim().toLowerCase(),
        Number(item.amount).toFixed(2),
        item.type,
        String(item.category || "").trim().toLowerCase(),
        item.date
    ].join("|");
}

function validateImportedTransaction(item) {
    const data = {
        title: String(item.title || "").trim(),
        amount: Number(item.amount),
        type: String(item.type || "").trim().toLowerCase(),
        category: String(item.category || "").trim(),
        date: String(item.date || "").trim()
    };

    if (!data.title || data.title.length > 60) return null;
    if (!isValidAmount(data.amount)) return null;
    if (!["income", "expense"].includes(data.type)) return null;
    if (!allowedCategories.includes(data.category)) return null;
    if (!isValidDate(data.date) || data.date > getLocalDate()) return null;

    return data;
}

// IMPORT CSV FILE
async function importTransactionsCSV(file) {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
        showToast("Please select a CSV file.");
        return;
    }

    if (file.size > MAX_IMPORT_FILE_SIZE) {
        showToast("File is too large. Maximum size is 5 MB.");
        return;
    }

    if (!file.size) {
        showToast("The selected CSV file is empty.");
        return;
    }

    try {
        const text = (await file.text()).replace(/^\uFEFF/, "");
        const rows = parseCSV(text);

        if (rows.length < 2) {
            showToast("CSV has no transaction records.");
            return;
        }

        const headers = rows[0].map(header => header.trim().toLowerCase());
        const required = ["title", "amount", "type", "category", "date"];
        const indexes = Object.fromEntries(
            required.map(header => [header, headers.indexOf(header)])
        );

        const missing = required.filter(header => indexes[header] === -1);

        if (missing.length) {
            showToast("Missing CSV columns: " + missing.join(", "));
            return;
        }

        const dataRows = rows.slice(1);

        if (dataRows.length > MAX_IMPORT_ROWS) {
            showToast("Maximum 5000 transactions can be imported at once.");
            return;
        }

        const existingKeys = new Set(transactions.map(getTransactionKey));
        const imported = [];
        let skipped = 0;

        dataRows.forEach(row => {
            const raw = Object.fromEntries(
                required.map(header => [header, row[indexes[header]] ?? ""])
            );

            const item = validateImportedTransaction(raw);

            if (!item || existingKeys.has(getTransactionKey(item))) {
                skipped++;
                return;
            }

            existingKeys.add(getTransactionKey(item));
            imported.push(item);
        });

        const status = $("#importStatus");

        if (!imported.length) {
            if (status) status.textContent = `Imported: 0 · Skipped: ${skipped}`;
            showToast(`No new records imported. ${skipped} skipped.`);
            return;
        }

        const previous = transactions;
        let nextId = Date.now();

        const newItems = imported.map(item => {
            while (transactions.some(existing => existing.id === nextId)) {
                nextId++;
            }

            return { id: nextId++, ...item };
        });

        transactions = [...transactions, ...newItems];

        if (!saveTransactions()) {
            transactions = previous;
            return;
        }

        refreshApp();

        if (status) {
            status.textContent = `Imported: ${newItems.length} · Skipped: ${skipped}`;
        }

        showToast(`${newItems.length} imported, ${skipped} skipped.`);

    } catch (error) {
        console.error("CSV import error:", error);
        showToast(error.message || "Unable to read this CSV file.");
    }
}

// CSV BUTTON SETUP
function setupDataTransfer() {
    const exportButton = $("#exportCsvBtn");
    const templateButton = $("#downloadTemplateBtn");
    const importButton = $("#importCsvBtn");
    const fileInput = $("#importCsvInput");

    if (!exportButton || !templateButton || !importButton || !fileInput) {
        console.error("CSV buttons or file input are missing from HTML.");
        return;
    }

    if (exportButton.dataset.csvReady === "true") return;

    [exportButton, templateButton, importButton, fileInput].forEach(element => {
        element.dataset.csvReady = "true";
    });

    exportButton.addEventListener("click", event => {
        event.preventDefault();
        exportTransactionsCSV();
    });

    templateButton.addEventListener("click", event => {
        event.preventDefault();
        downloadCSVTemplate();
    });

    importButton.addEventListener("click", event => {
        event.preventDefault();
        fileInput.click();
    });

    fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];

        if (file) await importTransactionsCSV(file);

        fileInput.value = "";
    });

    console.log("CSV Import/Export initialized successfully!");
}

// =========================================
// RECURRING PAYMENTS & TRANSACTIONS
// =========================================

const FINANCIAL_EVENTS_KEY = "finova_financial_events";
const LEGACY_PAYMENT_REMINDERS_KEY = "finova_payment_reminders";
let editingRecurringId = null;

(function addCombinedRecurringStyles() {
    if (document.getElementById("combinedRecurringStyles")) return;
    const style = document.createElement("style");
    style.id = "combinedRecurringStyles";
    style.textContent = `
        .recurring-summary-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 12px;
            margin: 18px 0;
        }
        .recurring-summary-card {
            padding: 15px 17px;
            border: 1px solid var(--border);
            border-radius: 12px;
            background: var(--surface);
        }
        .recurring-summary-card span {
            display: block;
            color: var(--muted);
            font-size: 12px;
            margin-bottom: 7px;
        }
        .recurring-summary-card strong {
            color: var(--text);
            font-size: 21px;
        }
        .recurring-kind-label {
            display: inline-block;
            width: fit-content;
            color: var(--primary);
            font-size: 11px;
            font-weight: 700;
            margin-top: 4px;
        }
        .recurring-status {
            display: inline-block;
            width: fit-content;
            padding: 4px 9px;
            border-radius: 20px;
            font-size: 10px;
            font-weight: 700;
            margin-top: 5px;
            background: var(--bg);
            color: var(--muted);
        }
        .recurring-status.active { color: var(--green); }
        .recurring-status.due,
        .recurring-status.overdue { color: var(--red); }
        .recurring-status.paused { color: var(--muted); }
        .recurring-paid-btn {
            color: var(--green) !important;
            border-color: var(--green) !important;
        }
        #recurringTypeGroup[hidden] { display: none !important; }
        @media(max-width: 650px) {
            .recurring-summary-grid { grid-template-columns: 1fr; }
        }
    `;
    document.head.appendChild(style);
})();

function addRecurringInterval(dateString, frequency) {
    const date = new Date(dateString + "T00:00:00");
    if (Number.isNaN(date.getTime())) return dateString;

    if (frequency === "weekly") {
        date.setDate(date.getDate() + 7);
        return getLocalDate(date);
    }

    if (frequency === "monthly" || frequency === "yearly") {
        const day = date.getDate();
        const next = frequency === "monthly"
            ? new Date(date.getFullYear(), date.getMonth() + 1, 1)
            : new Date(date.getFullYear() + 1, date.getMonth(), 1);
        const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
        next.setDate(Math.min(day, lastDay));
        return getLocalDate(next);
    }

    return dateString;
}

// Migrate saved reminders from the old separate reminder feature.
function migrateLegacyPaymentReminders() {
    let legacy;

    try {
        const stored = localStorage.getItem(LEGACY_PAYMENT_REMINDERS_KEY);
        if (!stored) return;
        legacy = JSON.parse(stored);
        if (!Array.isArray(legacy) || !legacy.length) return;
    } catch (error) {
        console.error("Could not read old payment reminders:", error);
        showToast("Old payment reminders could not be read.");
        return;
    }

    const previous = recurringTransactions.map(item => ({ ...item }));
    let migrated = 0;

    legacy.forEach(reminder => {
        if (!reminder?.id || !reminder.title) return;

        if (recurringTransactions.some(item =>
            item.legacyReminderId === reminder.id || item.id === `payment-${reminder.id}`
        )) return;

        const category = allowedCategories.includes(reminder.category)
            ? reminder.category
            : "Bills";
        const dueDate = isValidDate(reminder.nextDue)
            ? reminder.nextDue
            : getLocalDate();

        recurringTransactions.push({
            id: `payment-${reminder.id}`,
            legacyReminderId: reminder.id,
            kind: "payment",
            title: String(reminder.title).slice(0, 60),
            amount: Number(reminder.amount) || 0,
            type: "expense",
            category,
            frequency: ["weekly", "monthly", "yearly"].includes(reminder.frequency)
                ? reminder.frequency : "monthly",
            startDate: dueDate,
            nextDate: dueDate,
            active: !reminder.paused
        });
        migrated++;
    });

    if (!migrated) return;

    if (!saveRecurringTransactions()) {
        recurringTransactions = previous;
        showToast("Could not migrate old reminders. Original data is preserved.");
        return;
    }

    try {
        localStorage.removeItem(LEGACY_PAYMENT_REMINDERS_KEY);
    } catch (error) {
        console.warn("Could not clear old reminder storage:", error);
    }

    showToast(`${migrated} old payment reminder(s) migrated.`);
}

// Automatically create due transaction schedules, but never auto-mark a bill as paid.
function processDueRecurringTransactions() {
    const today = getLocalDate();
    const previousTransactions = [...transactions];
    const previousSchedules = recurringTransactions.map(item => ({ ...item }));
    let created = 0;
    let changed = false;

    recurringTransactions.forEach(schedule => {
        if (!schedule?.active || schedule.kind === "payment" ||
            !schedule.nextDate ||
            !["weekly", "monthly", "yearly"].includes(schedule.frequency)) return;

        let safety = 0;
        while (schedule.nextDate <= today && safety < 500) {
            const occurrence = schedule.nextDate;
            const exists = transactions.some(item =>
                String(item.recurringId) === String(schedule.id) &&
                (item.recurringDate || item.date) === occurrence
            );

            if (!exists) {
                transactions.push({
                    id: `recurring-${Date.now()}-${Math.floor(Math.random() * 1000000)}`,
                    title: schedule.title,
                    amount: Number(schedule.amount),
                    type: schedule.type,
                    category: schedule.category,
                    date: occurrence,
                    recurringId: schedule.id,
                    recurringDate: occurrence
                });
                created++;
            }

            const next = addRecurringInterval(occurrence, schedule.frequency);
            if (!next || next === occurrence) break;
            schedule.nextDate = next;
            changed = true;
            safety++;
        }
    });

    const txSaved = !created || saveTransactions();
    const schedulesSaved = !changed || saveRecurringTransactions();

    if (!txSaved || !schedulesSaved) {
        transactions = previousTransactions;
        recurringTransactions = previousSchedules;
        saveTransactions();
        saveRecurringTransactions();
        showToast("Recurring schedule processing failed.");
        return;
    }

    if (created) console.info(`${created} recurring transaction(s) generated.`);
}

function addRecurringCalendarEvent(schedule, date, paid) {
    let events = [];

    try {
        const raw = localStorage.getItem(FINANCIAL_EVENTS_KEY);
        events = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(events)) events = [];
    } catch (error) {
        console.error("Calendar data read failed:", error);
        showToast("Payment saved, but the calendar could not be updated.");
        return false;
    }

    const linkId = schedule.legacyReminderId || schedule.id;
    const exists = events.some(event =>
        (event.recurringId === schedule.id || event.reminderId === linkId) &&
        event.date === date
    );
    if (exists) return true;

    events.push({
        id: `recurring-event-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        reminderId: linkId,
        recurringId: schedule.id,
        title: schedule.title,
        amount: Number(schedule.amount),
        category: schedule.category,
        date,
        notes: `Recurring ${schedule.frequency} payment`,
        paid: Boolean(paid)
    });

    try {
        localStorage.setItem(FINANCIAL_EVENTS_KEY, JSON.stringify(events));
        window.dispatchEvent(new Event("finova:calendar-updated"));
        return true;
    } catch (error) {
        console.error("Calendar data save failed:", error);
        showToast("Payment recorded, but the calendar entry could not be saved.");
        return false;
    }
}

function markRecurringPaymentPaid(scheduleId) {
    const schedule = recurringTransactions.find(item =>
        String(item.id) === String(scheduleId)
    );
    if (!schedule || schedule.kind !== "payment" || !schedule.active) return;

    const occurrence = schedule.nextDate;
    if (!isValidDate(occurrence)) {
        showToast("This payment has an invalid due date.");
        return;
    }

    const previousTransactions = [...transactions];
    const previousSchedules = recurringTransactions.map(item => ({ ...item }));
    const exists = transactions.some(item =>
        String(item.recurringId) === String(schedule.id) &&
        (item.recurringDate || item.date) === occurrence
    );

    if (!exists) {
        transactions.push({
            id: `payment-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
            title: schedule.title,
            amount: Number(schedule.amount),
            type: "expense",
            category: schedule.category,
            date: occurrence,
            recurringId: schedule.id,
            recurringDate: occurrence
        });

        if (!saveTransactions()) {
            transactions = previousTransactions;
            return;
        }
    }

    const next = addRecurringInterval(occurrence, schedule.frequency);
    if (!next || next === occurrence) {
        transactions = previousTransactions;
        saveTransactions();
        showToast("Could not calculate the next due date.");
        return;
    }

    schedule.nextDate = next;

    if (!saveRecurringTransactions()) {
        transactions = previousTransactions;
        recurringTransactions = previousSchedules;
        saveTransactions();
        return;
    }

    addRecurringCalendarEvent(schedule, occurrence, true);
    refreshApp();
    showToast(`Payment marked paid. Next due: ${formatDate(next)}.`);
}

function renderRecurringTransactions() {
    const list = $("#recurringList");
    if (!list) return;
    list.innerHTML = "";

    const activeCount = recurringTransactions.filter(item => item.active).length;
    const paymentSchedules = recurringTransactions.filter(item => item.kind === "payment");
    const dueCount = paymentSchedules.filter(item =>
        item.active && item.nextDate <= getLocalDate()
    ).length;

    const summary = document.createElement("div");
    summary.className = "recurring-summary-grid";
    summary.innerHTML = `
        <div class="recurring-summary-card"><span>Active Schedules</span><strong>${activeCount}</strong></div>
        <div class="recurring-summary-card"><span>Payment Reminders</span><strong>${paymentSchedules.length}</strong></div>
        <div class="recurring-summary-card"><span>Due / Overdue</span><strong>${dueCount}</strong></div>
    `;
    list.appendChild(summary);

    if (!recurringTransactions.length) {
        const empty = document.createElement("p");
        empty.className = "recurring-empty";
        empty.textContent = "No recurring schedules yet. Add your first schedule to get started.";
        list.appendChild(empty);
        return;
    }

    const frequencyLabels = { weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" };

    [...recurringTransactions]
        .sort((a, b) => String(a.nextDate).localeCompare(String(b.nextDate)))
        .forEach(schedule => {
            const isPayment = schedule.kind === "payment";
            const overdue = schedule.nextDate < getLocalDate();
            const dueToday = schedule.nextDate === getLocalDate();

            const card = document.createElement("div");
            card.className = "recurring-item";

            const details = document.createElement("div");
            details.className = "recurring-item-details";

            const title = document.createElement("strong");
            title.textContent = schedule.title;

            const kind = document.createElement("span");
            kind.className = "recurring-kind-label";
            kind.textContent = isPayment ? "Recurring Payment" : "Recurring Transaction";

            const meta = document.createElement("span");
            meta.textContent = `${frequencyLabels[schedule.frequency] || schedule.frequency} · ${schedule.category} · Next: ${formatDate(schedule.nextDate)}`;

            const amount = document.createElement("span");
            amount.className = schedule.type === "income" ? "recurring-income" : "recurring-expense";
            amount.textContent = `${schedule.type === "income" ? "+ " : "- "}${formatMoney(schedule.amount)}`;

            const status = document.createElement("span");
            status.className = "recurring-status";
            if (!schedule.active) {
                status.textContent = "Paused";
                status.classList.add("paused");
            } else if (isPayment && overdue) {
                status.textContent = "Overdue";
                status.classList.add("overdue");
            } else if (isPayment && dueToday) {
                status.textContent = "Due Today";
                status.classList.add("due");
            } else {
                status.textContent = "Active";
                status.classList.add("active");
            }

            details.append(title, kind, meta, amount, status);

            const actions = document.createElement("div");
            actions.className = "recurring-item-actions";

            if (isPayment && schedule.active) {
                const paid = document.createElement("button");
                paid.type = "button";
                paid.className = "recurring-action-btn recurring-paid-btn";
                paid.textContent = "Mark Paid";
                paid.addEventListener("click", () => markRecurringPaymentPaid(schedule.id));
                actions.appendChild(paid);
            }

            const edit = document.createElement("button");
            edit.type = "button";
            edit.className = "recurring-action-btn";
            edit.textContent = "Edit";
            edit.addEventListener("click", () => openRecurringModal(schedule));

            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "recurring-action-btn";
            toggle.textContent = schedule.active ? "Pause" : "Resume";
            toggle.addEventListener("click", () => {
                const previous = schedule.active;
                schedule.active = !schedule.active;
                if (!saveRecurringTransactions()) {
                    schedule.active = previous;
                    return;
                }
                renderRecurringTransactions();
                showToast(schedule.active ? "Schedule resumed." : "Schedule paused.");
            });

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "recurring-action-btn recurring-delete-btn";
            remove.textContent = "Delete";
            remove.addEventListener("click", () => {
                openConfirm(`Delete recurring schedule "${schedule.title}"?`, () => {
                    const previous = recurringTransactions;
                    recurringTransactions = recurringTransactions.filter(item => item.id !== schedule.id);
                    if (!saveRecurringTransactions()) {
                        recurringTransactions = previous;
                        return;
                    }
                    renderRecurringTransactions();
                    showToast("Recurring schedule deleted.");
                });
            });

            actions.append(edit, toggle, remove);
            card.append(details, actions);
            list.appendChild(card);
        });
}

function updateRecurringKindFields() {
    const kind = $("#recurringKind");
    const group = $("#recurringTypeGroup");
    const type = $("#recurringType");
    if (!kind || !group || !type) return;

    const payment = kind.value === "payment";
    group.hidden = payment;
    type.disabled = payment;
    if (payment) type.value = "expense";
}

function openRecurringModal(schedule = null) {
    const form = $("#recurringForm");
    const modal = $("#recurringModal");
    if (!form || !modal) return;

    editingRecurringId = schedule ? schedule.id : null;
    form.reset();

    $("#recurringKind").value = schedule?.kind || "transaction";
    $("#recurringTitle").value = schedule?.title || "";
    $("#recurringAmount").value = schedule?.amount ?? "";
    $("#recurringType").value = schedule?.type || "expense";
    $("#recurringCategory").value = schedule?.category || "Bills";
    $("#recurringFrequency").value = schedule?.frequency || "monthly";
    $("#recurringStartDate").value = schedule?.nextDate || getLocalDate();

    const heading = $("#recurringModalTitle");
    const description = $("#recurringModalDescription");
    const submit = $("#recurringSubmitText");
    if (heading) heading.textContent = schedule ? "Edit Recurring Schedule" : "Add Recurring Schedule";
    if (description) description.textContent = "Set up a recurring transaction or payment.";
    if (submit) submit.textContent = schedule ? "Save Changes" : "Create Schedule";

    updateRecurringKindFields();
    modal.classList.add("show");
}

function closeRecurringModal() {
    $("#recurringModal")?.classList.remove("show");
    editingRecurringId = null;
}

function setupRecurringTransactions() {
    const addButton = $("#addRecurringBtn");
    const modal = $("#recurringModal");
    const closeButton = $("#closeRecurringModal");
    const form = $("#recurringForm");

    if (!addButton || !modal || !closeButton || !form) {
        console.warn("Recurring schedule HTML elements are missing.");
        return;
    }

    migrateLegacyPaymentReminders();

    addButton.addEventListener("click", () => openRecurringModal());
    closeButton.addEventListener("click", closeRecurringModal);
    $("#recurringKind")?.addEventListener("change", updateRecurringKindFields);

    modal.addEventListener("click", event => {
        if (event.target === modal) closeRecurringModal();
    });

    form.addEventListener("submit", event => {
        event.preventDefault();

        const kind = $("#recurringKind").value;
        const data = {
            title: $("#recurringTitle").value.trim(),
            amount: Number($("#recurringAmount").value),
            type: kind === "payment" ? "expense" : $("#recurringType").value,
            category: $("#recurringCategory").value,
            frequency: $("#recurringFrequency").value,
            startDate: $("#recurringStartDate").value
        };

        if (!["transaction", "payment"].includes(kind)) {
            showToast("Select a valid schedule type.");
            return;
        }
        if (!data.title || data.title.length > 60) {
            showToast("Enter a name (maximum 60 characters).");
            return;
        }
        if (!isValidAmount(data.amount)) {
            showToast("Enter a valid schedule amount.");
            return;
        }
        if (!["income", "expense"].includes(data.type)) {
            showToast("Select a valid transaction type.");
            return;
        }
        if (!allowedCategories.includes(data.category)) {
            showToast("Select a valid category.");
            return;
        }
        if (!["weekly", "monthly", "yearly"].includes(data.frequency)) {
            showToast("Select a valid repeat frequency.");
            return;
        }
        if (!isValidDate(data.startDate)) {
            showToast("Select a valid start date.");
            return;
        }

        const wasEditing = editingRecurringId !== null;
        const previous = recurringTransactions.map(item => ({ ...item }));

        if (wasEditing) {
            const existing = recurringTransactions.find(item =>
                String(item.id) === String(editingRecurringId)
            );
            if (!existing) return;

            Object.assign(existing, {
                kind,
                title: data.title,
                amount: data.amount,
                type: data.type,
                category: data.category,
                frequency: data.frequency,
                nextDate: data.startDate,
                active: existing.active !== false
            });
        } else {
            recurringTransactions.push({
                id: `recurring-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
                kind,
                ...data,
                nextDate: data.startDate,
                active: true
            });
        }

        if (!saveRecurringTransactions()) {
            recurringTransactions = previous;
            return;
        }

        processDueRecurringTransactions();
        refreshApp();
        closeRecurringModal();

        showToast(wasEditing
            ? "Recurring schedule updated successfully!"
            : kind === "payment"
                ? "Recurring payment reminder created!"
                : "Recurring transaction schedule created!"
        );
    });

    processDueRecurringTransactions();
    renderRecurringTransactions();
}

// =========================================
// BACKUP AND RESTORE
// =========================================

function getFinancialEventsForBackup() {
    const raw = localStorage.getItem(FINANCIAL_EVENTS_KEY);
    if (raw === null) return [];

    let events;
    try {
        events = JSON.parse(raw);
    } catch (error) {
        console.error("Could not parse calendar events for backup:", error);
        throw new Error("Calendar data is invalid.");
    }

    const categories = [...allowedCategories, "Rent", "EMI", "Subscription"];
    if (!financeUtils.isValidFinancialEvents(events, categories, MAX_AMOUNT)) {
        throw new Error("Calendar data is invalid.");
    }
    return events;
}

// CREATE BACKUP
function createFinovaBackup() {
    try {
        const backup = {
            app: "Finova Smart Finance Manager",
            version: BACKUP_VERSION,
            exportedAt: new Date().toISOString(),
            data: {
                transactions,
                settings,
                recurringTransactions,
                financialEvents: getFinancialEventsForBackup()
            }
        };

        const blob = new Blob(
            [JSON.stringify(backup, null, 4)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `finova-backup-${getLocalDate()}.json`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 2000);

        showToast("Finova backup downloaded successfully!");

    } catch (error) {
        console.error("Backup error:", error);
        showToast(error.message === "Calendar data is invalid."
            ? "Unable to back up invalid calendar data."
            : "Unable to create backup.");
    }
}

// VALIDATE BACKUP
function validateFinovaBackup(backup) {
    if (
        !backup ||
        backup.app !== "Finova Smart Finance Manager" ||
        ![1, BACKUP_VERSION].includes(backup.version) ||
        !backup.data
    ) return false;

    const data = backup.data;

    if (
        !Array.isArray(data.transactions) ||
        !Array.isArray(data.recurringTransactions) ||
        !data.settings ||
        typeof data.settings !== "object" ||
        Array.isArray(data.settings)
    ) return false;

    if (
        (backup.version >= 2 && !Array.isArray(data.financialEvents)) ||
        (data.financialEvents !== undefined &&
            !financeUtils.isValidFinancialEvents(
                data.financialEvents,
                [...allowedCategories, "Rent", "EMI", "Subscription"],
                MAX_AMOUNT
            ))
    ) return false;

    if (
        data.transactions.length > 50000 ||
        data.recurringTransactions.length > 1000
    ) return false;

    for (const item of data.transactions) {
        if (
            !item ||
            !["number", "string"].includes(typeof item.id) ||
            !String(item.id).trim() ||
            typeof item.title !== "string" ||
            !item.title.trim() ||
            item.title.length > 60 ||
            !isValidAmount(Number(item.amount)) ||
            !["income", "expense"].includes(item.type) ||
            !allowedCategories.includes(item.category) ||
            !isValidDate(item.date) ||
            item.date > getLocalDate()
        ) return false;
    }

    const saved = data.settings;

    if (
        !isValidAmount(Number(saved.budget)) ||
        !isValidAmount(Number(saved.goalTarget)) ||
        !Number.isFinite(Number(saved.goalSaved)) ||
        Number(saved.goalSaved) < 0 ||
        Number(saved.goalSaved) > MAX_AMOUNT ||
        typeof saved.goalName !== "string" ||
        !saved.goalName.trim() ||
        saved.goalName.length > 60 ||
        typeof saved.darkMode !== "boolean"
    ) return false;

    // Category budgets are optional for older backup files.
    if (
        saved.categoryBudgets !== undefined &&
        (
            !saved.categoryBudgets ||
            typeof saved.categoryBudgets !== "object" ||
            Array.isArray(saved.categoryBudgets)
        )
    ) return false;

    if (saved.categoryBudgets !== undefined) {
        for (const [category, amount] of Object.entries(saved.categoryBudgets)) {
            if (
                !expenseCategories.includes(category) ||
                !isValidAmount(Number(amount))
            ) return false;
        }
    }

    if (saved.savingsGoals !== undefined) {
        if (!Array.isArray(saved.savingsGoals) || saved.savingsGoals.length > 50) return false;
        for (const goal of saved.savingsGoals) {
            if (!goal || typeof goal.name !== "string" || !goal.name.trim() || goal.name.length > 60 ||
                !isValidAmount(Number(goal.target)) || !Number.isFinite(Number(goal.saved)) ||
                Number(goal.saved) < 0 || Number(goal.saved) > MAX_AMOUNT ||
                (goal.deadline && !isValidDate(goal.deadline))) return false;
        }
    }

    for (const item of data.recurringTransactions) {
        if (
            !item ||
            !["number", "string"].includes(typeof item.id) ||
            !String(item.id).trim() ||
            typeof item.title !== "string" ||
            !item.title.trim() ||
            item.title.length > 60 ||
            !isValidAmount(Number(item.amount)) ||
            !["income", "expense"].includes(item.type) ||
            !allowedCategories.includes(item.category) ||
            !["weekly", "monthly", "yearly"].includes(item.frequency) ||
            !isValidDate(item.startDate) ||
            !isValidDate(item.nextDate) ||
            typeof item.active !== "boolean"
        ) return false;
    }

    return true;
}

// RESTORE BACKUP
async function restoreFinovaBackup(file) {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".json")) {
        showToast("Please select a JSON backup file.");
        return;
    }

    if (file.size > MAX_BACKUP_FILE_SIZE) {
        showToast("Backup file is too large. Maximum size is 10 MB.");
        return;
    }

    if (!file.size) {
        showToast("The selected backup file is empty.");
        return;
    }

    try {
        const backup = JSON.parse(await file.text());

        if (!validateFinovaBackup(backup)) {
            showToast("Invalid or unsupported Finova backup file.");
            return;
        }

        openConfirm(
            "Restore this backup? Your current transactions, settings, category budgets, recurring schedules and (for version 2 backups) calendar events will be replaced.",
            () => {
        const previous = {
            transactions,
            settings,
            recurringTransactions,
            storage: {
                transactions: localStorage.getItem(STORAGE_KEY),
                settings: localStorage.getItem(SETTINGS_KEY),
                recurring: localStorage.getItem(RECURRING_KEY),
                financialEvents: localStorage.getItem(FINANCIAL_EVENTS_KEY)
            }
        };

        transactions = backup.data.transactions.map(item => ({
            ...item,
            amount: Number(item.amount)
        }));

        settings = {
            ...defaultSettings,
            ...backup.data.settings,
            savingsGoals: Array.isArray(backup.data.settings.savingsGoals)
                ? backup.data.settings.savingsGoals
                : [{
                    id: `goal-${Date.now()}`,
                    name: backup.data.settings.goalName || defaultSettings.goalName,
                    target: Number(backup.data.settings.goalTarget) || defaultSettings.goalTarget,
                    saved: Number(backup.data.settings.goalSaved) || 0,
                    deadline: "",
                    color: "purple",
                    createdAt: getLocalDate()
                }],
            categoryBudgets: sanitizeCategoryBudgets(
                backup.data.settings.categoryBudgets
            )
        };

        recurringTransactions = backup.data.recurringTransactions.map(item => ({
            ...item,
            amount: Number(item.amount)
        }));

        const saved = [
            saveTransactions(),
            saveSettings(),
            saveRecurringTransactions(),
            Array.isArray(backup.data.financialEvents)
                ? saveJSON(FINANCIAL_EVENTS_KEY, backup.data.financialEvents, "Unable to restore calendar events.")
                : true
        ].every(Boolean);

        if (!saved) {
            transactions = previous.transactions;
            settings = previous.settings;
            recurringTransactions = previous.recurringTransactions;

            try {
                const restoreStorage = (key, value) => {
                    if (value === null) localStorage.removeItem(key);
                    else localStorage.setItem(key, value);
                };

                restoreStorage(STORAGE_KEY, previous.storage.transactions);
                restoreStorage(SETTINGS_KEY, previous.storage.settings);
                restoreStorage(RECURRING_KEY, previous.storage.recurring);
                restoreStorage(FINANCIAL_EVENTS_KEY, previous.storage.financialEvents);
            } catch (error) {
                console.error("Rollback error:", error);
            }

            refreshApp();
            applyTheme();
            showToast("Restore failed. Previous data was recovered where possible.");
            return;
        }

        refreshApp();
        applyTheme();
        if (Array.isArray(backup.data.financialEvents)) {
            window.dispatchEvent(new Event("finova:calendar-updated"));
        }
        showToast("Finova data restored successfully!");
            }
        );

    } catch (error) {
        console.error("Restore error:", error);
        showToast("Could not restore backup. Please check the JSON file.");
    }
}

// BACKUP BUTTONS
function setupBackupRestore() {
    const backupButton = $("#backupBtn");
    const restoreButton = $("#restoreBtn");
    const fileInput = $("#restoreFileInput");

    if (!backupButton || !restoreButton || !fileInput) {
        console.warn("Backup and Restore HTML elements are missing.");
        return;
    }

    backupButton.addEventListener("click", createFinovaBackup);

    restoreButton.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];

        if (file) await restoreFinovaBackup(file);

        fileInput.value = "";
    });

    console.log("Finova Backup/Restore initialized successfully!");
}

// =========================================
// DARK MODE
// =========================================

function applyTheme() {
    document.body.classList.toggle("dark", Boolean(settings.darkMode));

    const button = $("#themeBtn");
    if (!button) return;

    button.innerHTML = settings.darkMode
        ? '<i class="fa-solid fa-sun"></i>'
        : '<i class="fa-regular fa-moon"></i>';
}

function setupTheme() {
    $("#themeBtn")?.addEventListener("click", () => {
        const previous = settings.darkMode;
        settings.darkMode = !settings.darkMode;

        if (!saveSettings()) {
            settings.darkMode = previous;
            return;
        }

        applyTheme();
        updateProfileDisplay();

        showToast(settings.darkMode
            ? "Dark mode enabled"
            : "Light mode enabled"
        );
    });
}

// =========================================
// SETTINGS
// =========================================

function updateProfileDisplay() {
    const name = String(settings.profileName || defaultSettings.profileName).trim();
    const parts = name.split(/\s+/).filter(Boolean);
    const initials = parts.slice(0, 2).map(part => part[0]).join("").toUpperCase() || "FA";
    const avatar = $(".avatar");
    const profileName = $(".profile strong");
    const welcomeName = $(".welcome-section h1");
    const profileInput = $("#profileNameInput");

    if (avatar) avatar.textContent = initials;
    if (profileName) profileName.textContent = name;
    if (welcomeName) welcomeName.firstChild.nodeValue = `Welcome back, ${name}! 👋`;
    if (profileInput) profileInput.value = name;

    const themeToggle = $("#settingsThemeBtn");
    if (themeToggle) {
        themeToggle.setAttribute("aria-checked", settings.darkMode ? "true" : "false");
        themeToggle.classList.toggle("active", settings.darkMode);
    }
}

function setupSettings() {
    updateProfileDisplay();

    $("#saveProfileBtn")?.addEventListener("click", () => {
        const input = $("#profileNameInput");
        const name = input?.value.trim();
        if (!name) {
            showToast("Enter a display name.");
            input?.focus();
            return;
        }

        const previous = settings.profileName;
        settings.profileName = name.slice(0, 60);
        if (!saveSettings()) {
            settings.profileName = previous;
            return;
        }

        updateProfileDisplay();
        showToast("Profile updated.");
    });

    $("#settingsThemeBtn")?.addEventListener("click", () => $("#themeBtn")?.click());

    $("#resetDataBtn")?.addEventListener("click", () => {
        openConfirm(
            "Reset all Finova data? This will remove transactions, budgets, schedules, goals, calendar events and preferences.",
            () => {
                const keys = [
                    STORAGE_KEY,
                    SETTINGS_KEY,
                    RECURRING_KEY,
                    "finova_financial_events",
                    "finova_smart_insights"
                ];

                keys.forEach(key => localStorage.removeItem(key));

                transactions = [...defaultTransactions];
                recurringTransactions = [];
                settings = { ...defaultSettings, categoryBudgets: {} };
                saveTransactions();
                saveRecurringTransactions();
                saveSettings();

                refreshApp();
                window.dispatchEvent(new Event("finova:calendar-updated"));
                updateProfileDisplay();
                applyTheme();
                showToast("Finova data reset.");
            }
        );
    });
}

// =========================================
// MOBILE NAVIGATION
// =========================================

function setupNavigation() {
    const navigationItems = [
        ["#dashboard", "Dashboard"],
        ["#transactions", "Transactions"],
        ["#analytics", "Analytics"],
        ["#recurring", "Recurring Payments & Transactions"],
        ["#categoryBudgets", "Category Budgets"],
        ["#budgets", "Budgets"],
        ["#goals", "Savings Goals"],
        ["#monthlyReports", "Monthly Reports"],
        ["#smartInsights", "Smart Insights"],
        ["#financialCalendar", "Financial Calendar"],
        ["#settings", "Settings"]
    ];

    const updatePageHeading = link => {
        const label = navigationItems.find(([href]) => href === link.getAttribute("href"))?.[1];
        if (!label) return;
        const heading = $(".topbar h2");
        const breadcrumb = $(".breadcrumb");
        if (heading) heading.textContent = label;
        if (breadcrumb) breadcrumb.textContent = `Pages / ${label}`;
    };

    const activeLink = navigationItems
        .map(([href]) => $(`.nav-link[href="${href}"]`))
        .find(link => link && link.classList.contains("active"));
    if (activeLink) updatePageHeading(activeLink);

    $("#menuBtn")?.addEventListener("click", () => {
        const open = $("#sidebar")?.classList.toggle("open");
        document.body.classList.toggle("sidebar-open", Boolean(open));
    });

    $$(".nav-link").forEach(link => {
        link.addEventListener("click", () => {
            $$(".nav-link").forEach(item =>
                item.classList.remove("active")
            );

            link.classList.add("active");
            updatePageHeading(link);

            if (window.innerWidth <= 760) {
                $("#sidebar")?.classList.remove("open");
                document.body.classList.remove("sidebar-open");
            }
        });
    });

    document.addEventListener("click", event => {
        if (window.innerWidth > 760 || !document.body.classList.contains("sidebar-open")) return;
        if (event.target.closest("#sidebar") || event.target.closest("#menuBtn")) return;
        $("#sidebar")?.classList.remove("open");
        document.body.classList.remove("sidebar-open");
    });
}

function arrangeDashboardSections() {
    const main = $(".main-content");
    const footer = $(".footer");
    if (!main || !footer) return;

    const sectionOrder = [
        "#dashboard",
        ".stats-grid",
        "#transactions",
        "#analytics",
        "#recurring",
        "#categoryBudgets",
        ".bottom-grid",
        "#monthlyReports",
        "#smartInsights",
        "#financialCalendar",
        "#settings"
    ];

    sectionOrder.forEach(selector => {
        const section = $(selector);
        if (section?.parentElement === main) {
            main.insertBefore(section, footer);
        }
    });
}

// =========================================
// CURRENT DATE
// =========================================

function updateCurrentDate() {
    const element = $("#currentDate");
    if (!element) return;

    element.textContent = new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

// =========================================
// APP INITIALIZATION
// =========================================

function initApp() {
    try {
        arrangeDashboardSections();
        setupConfirmDialog();
        setupModalAccessibility();
        setupTransactionControls();
        setupBudget();
        setupCategoryBudgets();
        setupGoal();
        setupAnalytics();
        setupDataTransfer();
        setupBackupRestore();
        setupRecurringTransactions();
        setupTheme();
        setupSettings();
        setupNavigation();

        updateCurrentDate();
        applyTheme();
        refreshApp();

        console.log("Finova Finance Manager initialized successfully!");

    } catch (error) {
        console.error("Finova initialization error:", error);

        showToast("Finova could not start correctly. Please check the browser console.");
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
} else {
    initApp();
}

/* =========================================
   FINOVA - MONTHLY FINANCIAL REPORTS
   Monthly Summary, Comparison, Categories,
   CSV Export and Print / PDF
========================================= */

(function setupFinovaMonthlyReports() {
    "use strict";

    const reportStyle = document.createElement("style");

    reportStyle.textContent = `
        .monthly-report-panel {
            margin-top: 24px;
        }

        .report-toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
            margin-bottom: 22px;
        }

        .report-toolbar-actions {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
        }

        .report-month-input {
            padding: 11px 14px;
            border: 1px solid var(--border);
            border-radius: 10px;
            background: var(--surface);
            color: var(--text);
            font: inherit;
        }

        .report-action-btn {
            border: 1px solid var(--border);
            background: var(--surface);
            color: var(--text);
            padding: 10px 15px;
            border-radius: 10px;
            cursor: pointer;
            font: inherit;
            font-weight: 600;
        }

        .report-action-btn:hover {
            border-color: var(--primary);
            color: var(--primary);
        }

        .report-summary-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 16px;
            margin-bottom: 20px;
        }

        .report-stat-card {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 14px;
            padding: 19px;
            min-width: 0;
        }

        .report-stat-card span {
            display: block;
            color: var(--muted);
            font-size: 13px;
            margin-bottom: 10px;
        }

        .report-stat-card strong {
            display: block;
            font-size: clamp(17px, 2vw, 23px);
            color: var(--text);
            overflow-wrap: anywhere;
        }

        .report-stat-card small {
            display: block;
            margin-top: 9px;
            color: var(--muted);
            font-size: 12px;
        }

        .report-positive {
            color: var(--green) !important;
        }

        .report-negative {
            color: var(--red) !important;
        }

        .report-details-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 18px;
        }

        .report-detail-card {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 14px;
            padding: 20px;
            min-width: 0;
        }

        .report-detail-card h3 {
            color: var(--text);
            font-size: 16px;
            margin: 0 0 18px;
        }

        .report-category-row {
            margin-bottom: 18px;
        }

        .report-category-heading {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
            margin-bottom: 8px;
            color: var(--text);
            font-size: 13px;
        }

        .report-category-track {
            height: 8px;
            width: 100%;
            background: var(--border);
            border-radius: 20px;
            overflow: hidden;
        }

        .report-category-fill {
            height: 100%;
            border-radius: inherit;
            background: var(--primary);
        }

        .report-comparison-row {
            display: flex;
            justify-content: space-between;
            gap: 12px;
            padding: 13px 0;
            border-bottom: 1px solid var(--border);
            color: var(--text);
            font-size: 14px;
        }

        .report-comparison-row:last-child {
            border-bottom: 0;
        }

        .report-empty {
            color: var(--muted);
            font-size: 13px;
            padding: 10px 0;
        }

        .report-highlight {
            padding: 15px;
            background: var(--bg);
            border-radius: 10px;
            margin-top: 12px;
        }

        .report-highlight span {
            display: block;
            color: var(--muted);
            font-size: 12px;
            margin-bottom: 7px;
        }

        .report-highlight strong {
            color: var(--text);
            font-size: 16px;
            overflow-wrap: anywhere;
        }

        .report-print-heading {
            display: none;
        }

        @media(max-width: 900px) {
            .report-summary-grid {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }
        }

        @media(max-width: 600px) {
            .report-details-grid {
                grid-template-columns: 1fr;
            }

            .report-toolbar {
                align-items: stretch;
            }

            .report-month-input {
                width: 100%;
            }

            .report-toolbar-actions {
                width: 100%;
            }

            .report-action-btn {
                flex: 1;
            }
        }

        @media print {
            body * {
                visibility: hidden !important;
            }

            #monthlyReports,
            #monthlyReports * {
                visibility: visible !important;
            }

            #monthlyReports {
                position: absolute;
                left: 0;
                top: 0;
                width: 100%;
                margin: 0;
                padding: 15px;
                background: white !important;
                color: black !important;
            }

            #monthlyReports .report-toolbar-actions,
            #monthlyReports .report-month-input {
                display: none !important;
            }

            #monthlyReports .report-stat-card,
            #monthlyReports .report-detail-card {
                background: white !important;
                border: 1px solid #ddd !important;
                break-inside: avoid;
            }

            #monthlyReports .report-stat-card strong,
            #monthlyReports .report-detail-card h3,
            #monthlyReports .report-category-heading,
            #monthlyReports .report-comparison-row,
            #monthlyReports .report-highlight strong {
                color: black !important;
            }

            #monthlyReports .report-print-heading {
                display: block;
                margin-bottom: 20px;
            }

            #monthlyReports .report-summary-grid {
                grid-template-columns: repeat(2, 1fr);
            }

            #monthlyReports .report-details-grid {
                grid-template-columns: repeat(2, 1fr);
            }
        }
    `;

    document.head.appendChild(reportStyle);

    // Create report section
    const reportSection = document.createElement("section");

    reportSection.id = "monthlyReports";
    reportSection.className = "panel monthly-report-panel";

    reportSection.innerHTML = `
        <div class="panel-header">
            <div>
                <h3>
                    <i class="fa-solid fa-file-invoice-dollar"></i>
                    Monthly Financial Reports
                </h3>
                <p>Review your monthly financial performance.</p>
            </div>
        </div>

        <div class="report-print-heading">
            <h2>Finova - Monthly Financial Report</h2>
            <p id="reportPrintMonth"></p>
        </div>

        <div class="report-toolbar">
            <input
                type="month"
                id="reportMonthInput"
                class="report-month-input"
                aria-label="Select report month"
            >

            <div class="report-toolbar-actions">
                <button type="button" class="report-action-btn" id="reportCsvBtn">
                    <i class="fa-solid fa-file-csv"></i>
                    Export CSV
                </button>

                <button type="button" class="report-action-btn" id="reportPrintBtn">
                    <i class="fa-solid fa-print"></i>
                    Print / PDF
                </button>
            </div>
        </div>

        <div class="report-summary-grid">
            <div class="report-stat-card">
                <span>Total Income</span>
                <strong id="reportIncome">₹0</strong>
                <small>Selected month</small>
            </div>

            <div class="report-stat-card">
                <span>Total Expenses</span>
                <strong id="reportExpenses">₹0</strong>
                <small>Selected month</small>
            </div>

            <div class="report-stat-card">
                <span>Net Savings</span>
                <strong id="reportSavings">₹0</strong>
                <small id="reportSavingsNote">Income minus expenses</small>
            </div>

            <div class="report-stat-card">
                <span>Savings Rate</span>
                <strong id="reportSavingsRate">0%</strong>
                <small>Percentage of income saved</small>
            </div>
        </div>

        <div class="report-details-grid">
            <div class="report-detail-card">
                <h3>
                    <i class="fa-solid fa-chart-pie"></i>
                    Expense Breakdown
                </h3>
                <div id="reportCategoryList"></div>
            </div>

            <div class="report-detail-card">
                <h3>
                    <i class="fa-solid fa-chart-line"></i>
                    Previous Month Comparison
                </h3>
                <div id="reportComparison"></div>

                <div class="report-highlight">
                    <span>Highest Expense</span>
                    <strong id="reportHighestExpense">No expense found</strong>
                </div>

                <div class="report-highlight">
                    <span>Transactions This Month</span>
                    <strong id="reportTransactionCount">0</strong>
                </div>
            </div>
        </div>
    `;

    // Insert report before Analytics
    const analyticsSection = document.querySelector("#analytics");

    if (analyticsSection?.parentElement) {
        analyticsSection.parentElement.insertBefore(
            reportSection,
            analyticsSection
        );
    } else {
        const main = document.querySelector("main");

        if (main) {
            main.appendChild(reportSection);
        } else {
            console.error("Finova report section could not find main content.");
            return;
        }
    }

    // Add navigation link
    const existingNav = document.querySelector(".nav-link");

    if (existingNav?.parentElement) {
        const navLink = document.createElement("a");

        navLink.href = "#monthlyReports";
        navLink.className = "nav-link";
        navLink.innerHTML = `
            <i class="fa-solid fa-file-invoice-dollar"></i>
            <span>Monthly Reports</span>
        `;

        existingNav.parentElement.appendChild(navLink);

        navLink.addEventListener("click", event => {
            event.preventDefault();

            document.querySelectorAll(".nav-link").forEach(link => {
                link.classList.remove("active");
            });

            navLink.classList.add("active");

            reportSection.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            if (window.innerWidth <= 760) {
                document.querySelector("#sidebar")?.classList.remove("open");
            }
        });
    }

    const monthInput = document.querySelector("#reportMonthInput");

    const currentMonth = () => {
        const date = new Date();

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0")
        ].join("-");
    };

    monthInput.value = currentMonth();

    function getPreviousMonth(month) {
        const [year, monthNumber] = month.split("-").map(Number);
        const date = new Date(year, monthNumber - 2, 1);

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0")
        ].join("-");
    }

    function getMonthTransactions(month) {
        return transactions.filter(item =>
            typeof item.date === "string" &&
            item.date.startsWith(month + "-")
        );
    }

    function getReportTotals(items) {
        const income = items
            .filter(item => item.type === "income")
            .reduce((sum, item) => sum + Number(item.amount || 0), 0);

        const expenses = items
            .filter(item => item.type === "expense")
            .reduce((sum, item) => sum + Number(item.amount || 0), 0);

        return {
            income,
            expenses,
            savings: income - expenses
        };
    }

    function formatMonthLabel(month) {
        const [year, monthNumber] = month.split("-").map(Number);

        return new Date(year, monthNumber - 1, 1)
            .toLocaleDateString("en-IN", {
                month: "long",
                year: "numeric"
            });
    }

    function setText(selector, value) {
        const element = document.querySelector(selector);

        if (element) element.textContent = value;
    }

    function renderCategoryBreakdown(items) {
        const container = document.querySelector("#reportCategoryList");

        container.replaceChildren();

        const categories = {};

        items
            .filter(item => item.type === "expense")
            .forEach(item => {
                categories[item.category] =
                    (categories[item.category] || 0) + Number(item.amount);
            });

        const sorted = Object.entries(categories)
            .sort((a, b) => b[1] - a[1]);

        if (!sorted.length) {
            const empty = document.createElement("p");
            empty.className = "report-empty";
            empty.textContent = "No expenses recorded for this month.";
            container.appendChild(empty);
            return;
        }

        const total = sorted.reduce((sum, item) => sum + item[1], 0);

        sorted.forEach(([category, amount]) => {
            const percentage = total > 0 ? amount / total * 100 : 0;

            const row = document.createElement("div");
            row.className = "report-category-row";

            const heading = document.createElement("div");
            heading.className = "report-category-heading";

            const name = document.createElement("span");
            name.textContent = category;

            const value = document.createElement("strong");
            value.textContent = formatMoney(amount);

            heading.append(name, value);

            const track = document.createElement("div");
            track.className = "report-category-track";

            const fill = document.createElement("div");
            fill.className = "report-category-fill";
            fill.style.width = `${percentage}%`;

            track.appendChild(fill);

            const percentageText = document.createElement("small");
            percentageText.textContent = `${percentage.toFixed(1)}% of expenses`;
            percentageText.style.color = "var(--muted)";

            row.append(heading, track, percentageText);
            container.appendChild(row);
        });
    }

    function renderComparison(current, previous) {
        const container = document.querySelector("#reportComparison");
        container.replaceChildren();

        const currentTotals = getReportTotals(current);
        const previousTotals = getReportTotals(previous);

        const rows = [
            {
                label: "Income",
                current: currentTotals.income,
                previous: previousTotals.income
            },
            {
                label: "Expenses",
                current: currentTotals.expenses,
                previous: previousTotals.expenses
            },
            {
                label: "Net Savings",
                current: currentTotals.savings,
                previous: previousTotals.savings
            }
        ];

        rows.forEach(item => {
            const row = document.createElement("div");
            row.className = "report-comparison-row";

            const label = document.createElement("span");
            label.textContent = item.label;

            const values = document.createElement("strong");
            values.textContent =
                `${formatMoney(item.current)} · Previous: ${formatMoney(item.previous)}`;

            row.append(label, values);
            container.appendChild(row);
        });
    }

    function renderReport() {
        const month = monthInput.value;

        if (!/^\d{4}-\d{2}$/.test(month)) return;

        const currentItems = getMonthTransactions(month);
        const previousItems = getMonthTransactions(getPreviousMonth(month));

        const totals = getReportTotals(currentItems);

        const savingsRate = totals.income > 0
            ? totals.savings / totals.income * 100
            : 0;

        setText("#reportIncome", formatMoney(totals.income));
        setText("#reportExpenses", formatMoney(totals.expenses));
        setText("#reportSavings", formatMoney(totals.savings));
        setText("#reportSavingsRate", `${savingsRate.toFixed(1)}%`);

        const savingsElement = document.querySelector("#reportSavings");

        savingsElement?.classList.toggle(
            "report-positive",
            totals.savings >= 0
        );

        savingsElement?.classList.toggle(
            "report-negative",
            totals.savings < 0
        );

        setText(
            "#reportSavingsNote",
            totals.savings >= 0
                ? "You spent less than your income."
                : "Your expenses exceeded your income."
        );

        setText("#reportPrintMonth", formatMonthLabel(month));
        setText("#reportTransactionCount", currentItems.length);

        const highest = currentItems
            .filter(item => item.type === "expense")
            .sort((a, b) => Number(b.amount) - Number(a.amount))[0];

        setText(
            "#reportHighestExpense",
            highest
                ? `${highest.title} · ${formatMoney(highest.amount)}`
                : "No expense found"
        );

        renderCategoryBreakdown(currentItems);
        renderComparison(currentItems, previousItems);
    }

    // Month selector
    monthInput.addEventListener("change", renderReport);

    // CSV export
    document.querySelector("#reportCsvBtn").addEventListener("click", () => {
        const month = monthInput.value;

        if (!month) return;

        const items = getMonthTransactions(month);

        if (!items.length) {
            showToast("No transactions available for this month.");
            return;
        }

        const totals = getReportTotals(items);

        const rows = [
            ["Finova Monthly Financial Report"],
            ["Month", formatMonthLabel(month)],
            [],
            ["Income", totals.income],
            ["Expenses", totals.expenses],
            ["Net Savings", totals.savings],
            [
                "Savings Rate",
                `${totals.income > 0
                    ? (totals.savings / totals.income * 100).toFixed(1)
                    : 0}%`
            ],
            [],
            ["Transaction Title", "Amount", "Type", "Category", "Date"],
            ...items.map(item => [
                item.title,
                item.amount,
                item.type,
                item.category,
                item.date
            ])
        ];

        if (typeof downloadCSV === "function") {
            const success = downloadCSV(
                `finova-monthly-report-${month}.csv`,
                rows
            );

            if (success) showToast("Monthly report exported successfully!");
        } else {
            showToast("CSV export is currently unavailable.");
        }
    });

    // Print / Save as PDF
    document.querySelector("#reportPrintBtn").addEventListener("click", () => {
        renderReport();
        window.print();
    });

    // Initial report
    renderReport();

    // Refresh report whenever transactions are updated
    if (typeof refreshApp === "function") {
        const originalRefreshApp = refreshApp;

        window.refreshApp = function (...args) {
            originalRefreshApp.apply(this, args);
            renderReport();
        };
    }

    console.log("Finova Monthly Financial Reports initialized!");
})();

/* ==========================================
   FINOVA - SMART SPENDING INSIGHTS
========================================== */

(function initSmartSpendingInsights() {
    "use strict";

    const style = document.createElement("style");

    style.textContent = `
        .smart-insights-panel {
            margin-top: 24px;
        }

        .insights-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 16px;
            margin-top: 20px;
        }

        .insight-card {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 14px;
            padding: 19px;
            min-width: 0;
        }

        .insight-card-header {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 13px;
        }

        .insight-icon {
            width: 42px;
            height: 42px;
            border-radius: 12px;
            display: grid;
            place-items: center;
            background: var(--primary-light);
            color: var(--primary);
            flex-shrink: 0;
        }

        .insight-card h4 {
            color: var(--text);
            font-size: 15px;
            margin: 0;
        }

        .insight-card p {
            color: var(--muted);
            font-size: 13px;
            line-height: 1.7;
            margin: 0;
            overflow-wrap: anywhere;
        }

        .insight-value {
            display: block;
            color: var(--text);
            font-size: 22px;
            font-weight: 700;
            margin: 10px 0;
            overflow-wrap: anywhere;
        }

        .insight-status {
            display: inline-block;
            margin-top: 12px;
            padding: 5px 10px;
            border-radius: 20px;
            background: var(--bg);
            color: var(--muted);
            font-size: 11px;
            font-weight: 600;
        }

        .insight-status.good {
            color: var(--green);
        }

        .insight-status.warning {
            color: var(--red);
        }

        .insights-suggestions {
            margin-top: 20px;
            padding: 20px;
            border: 1px solid var(--border);
            border-radius: 14px;
            background: var(--surface);
        }

        .insights-suggestions h3 {
            color: var(--text);
            font-size: 16px;
            margin: 0 0 15px;
        }

        .insight-suggestion {
            display: flex;
            align-items: flex-start;
            gap: 12px;
            padding: 12px 0;
            border-bottom: 1px solid var(--border);
            color: var(--text);
            font-size: 13px;
            line-height: 1.6;
        }

        .insight-suggestion:last-child {
            border-bottom: 0;
        }

        .insight-suggestion i {
            color: var(--primary);
            margin-top: 3px;
        }

        .insights-empty {
            color: var(--muted);
            font-size: 13px;
            padding: 12px 0;
        }

        @media(max-width: 650px) {
            .insights-grid {
                grid-template-columns: 1fr;
            }
        }

        @media print {
            #smartInsights {
                display: none !important;
            }
        }
    `;

    document.head.appendChild(style);

    const section = document.createElement("section");

    section.id = "smartInsights";
    section.className = "panel smart-insights-panel";

    section.innerHTML = `
        <div class="panel-header">
            <div>
                <h3>
                    <i class="fa-solid fa-lightbulb"></i>
                    Smart Spending Insights
                </h3>
                <p>Understand your spending habits with automatic insights.</p>
            </div>
        </div>

        <div class="insights-grid">

            <div class="insight-card">
                <div class="insight-card-header">
                    <div class="insight-icon">
                        <i class="fa-solid fa-ranking-star"></i>
                    </div>
                    <h4>Top Spending Category</h4>
                </div>

                <strong class="insight-value" id="insightTopCategory">
                    No data
                </strong>

                <p id="insightTopCategoryText">
                    Your highest spending category will appear here.
                </p>
            </div>

            <div class="insight-card">
                <div class="insight-card-header">
                    <div class="insight-icon">
                        <i class="fa-solid fa-chart-line"></i>
                    </div>
                    <h4>Expense Trend</h4>
                </div>

                <strong class="insight-value" id="insightExpenseTrend">
                    ₹0
                </strong>

                <p id="insightExpenseTrendText">
                    Your month-to-month expense comparison.
                </p>

                <span class="insight-status" id="insightExpenseStatus">
                    Waiting for data
                </span>
            </div>

            <div class="insight-card">
                <div class="insight-card-header">
                    <div class="insight-icon">
                        <i class="fa-solid fa-wallet"></i>
                    </div>
                    <h4>Monthly Budget Status</h4>
                </div>

                <strong class="insight-value" id="insightBudgetValue">
                    ₹0
                </strong>

                <p id="insightBudgetText">
                    Your monthly budget analysis.
                </p>

                <span class="insight-status" id="insightBudgetStatus">
                    Waiting for data
                </span>
            </div>

            <div class="insight-card">
                <div class="insight-card-header">
                    <div class="insight-icon">
                        <i class="fa-solid fa-piggy-bank"></i>
                    </div>
                    <h4>Savings Goal Progress</h4>
                </div>

                <strong class="insight-value" id="insightGoalValue">
                    0%
                </strong>

                <p id="insightGoalText">
                    Your savings goal progress.
                </p>

                <span class="insight-status good" id="insightGoalStatus">
                    Keep going
                </span>
            </div>

        </div>

        <div class="insights-suggestions">
            <h3>
                <i class="fa-solid fa-wand-magic-sparkles"></i>
                Smart Suggestions
            </h3>

            <div id="insightSuggestions">
                <p class="insights-empty">
                    Your personalized suggestions will appear here.
                </p>
            </div>
        </div>
    `;

    const reportSection = document.querySelector("#monthlyReports");
    const analyticsSection = document.querySelector("#analytics");

    if (reportSection?.parentElement) {
        reportSection.parentElement.insertBefore(section, reportSection);
    } else if (analyticsSection?.parentElement) {
        analyticsSection.parentElement.insertBefore(section, analyticsSection);
    } else {
        const main = document.querySelector("main");

        if (!main) {
            console.error("Smart Insights: main element not found.");
            return;
        }

        main.appendChild(section);
    }

    // Navigation
    const navLinks = document.querySelector(".nav-link");

    if (navLinks?.parentElement) {
        const nav = document.createElement("a");

        nav.href = "#smartInsights";
        nav.className = "nav-link";

        nav.innerHTML = `
            <i class="fa-solid fa-lightbulb"></i>
            <span>Smart Insights</span>
        `;

        navLinks.parentElement.appendChild(nav);

        nav.addEventListener("click", event => {
            event.preventDefault();

            document.querySelectorAll(".nav-link").forEach(link => {
                link.classList.remove("active");
            });

            nav.classList.add("active");

            section.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            if (window.innerWidth <= 760) {
                document.querySelector("#sidebar")?.classList.remove("open");
            }
        });
    }

    const money = amount => new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(Number(amount) || 0);

    function readStorage(key, fallback) {
        try {
            const value = localStorage.getItem(key);

            return value ? JSON.parse(value) : fallback;
        } catch (error) {
            console.warn("Smart Insights storage error:", error);
            return fallback;
        }
    }

    function getMonthKey(offset = 0) {
        const date = new Date();

        date.setDate(1);
        date.setMonth(date.getMonth() + offset);

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0")
        ].join("-");
    }

    function getMonthItems(items, month) {
        return items.filter(item =>
            typeof item.date === "string" &&
            item.date.startsWith(month + "-")
        );
    }

    function totalExpenses(items) {
        return items
            .filter(item => item.type === "expense")
            .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    }

    function renderSuggestions(messages) {
        const container = document.querySelector("#insightSuggestions");

        container.replaceChildren();

        if (!messages.length) {
            const empty = document.createElement("p");
            empty.className = "insights-empty";
            empty.textContent = "Add some transactions to receive insights.";
            container.appendChild(empty);
            return;
        }

        messages.forEach(message => {
            const row = document.createElement("div");
            row.className = "insight-suggestion";

            const icon = document.createElement("i");
            icon.className = "fa-solid fa-circle-check";

            const text = document.createElement("span");
            text.textContent = message;

            row.append(icon, text);
            container.appendChild(row);
        });
    }

    function renderInsights() {
        const items = readStorage("finova_transactions", []);
        const settings = readStorage("finova_settings", {});

        if (!Array.isArray(items)) return;

        const currentItems = getMonthItems(items, getMonthKey(0));
        const previousItems = getMonthItems(items, getMonthKey(-1));

        const currentExpenses = totalExpenses(currentItems);
        const previousExpenses = totalExpenses(previousItems);

        const currentIncome = currentItems
            .filter(item => item.type === "income")
            .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

        const messages = [];

        // 1. Top category
        const categoryTotals = {};

        currentItems
            .filter(item => item.type === "expense")
            .forEach(item => {
                const category = item.category || "Other";

                categoryTotals[category] =
                    (categoryTotals[category] || 0) +
                    (Number(item.amount) || 0);
            });

        const topCategory = Object.entries(categoryTotals)
            .sort((a, b) => b[1] - a[1])[0];

        if (topCategory) {
            document.querySelector("#insightTopCategory").textContent =
                topCategory[0];

            document.querySelector("#insightTopCategoryText").textContent =
                `${money(topCategory[1])} spent in this category this month.`;

            messages.push(
                `${topCategory[0]} is your highest spending category this month. Review these transactions to understand where the money is going.`
            );
        } else {
            document.querySelector("#insightTopCategory").textContent = "No data";

            document.querySelector("#insightTopCategoryText").textContent =
                "Add expense transactions to see your top category.";
        }

        // 2. Expense trend
        const trendValue = currentExpenses - previousExpenses;

        document.querySelector("#insightExpenseTrend").textContent =
            money(currentExpenses);

        const trendStatus = document.querySelector("#insightExpenseStatus");

        if (previousExpenses > 0) {
            const percentage = Math.abs(
                trendValue / previousExpenses * 100
            );

            if (trendValue > 0) {
                document.querySelector("#insightExpenseTrendText").textContent =
                    `Expenses increased by ${percentage.toFixed(1)}% compared with last month.`;

                trendStatus.textContent = "Expenses increased";
                trendStatus.className = "insight-status warning";

                messages.push(
                    `Your recorded expenses are ${percentage.toFixed(1)}% higher than last month. Check whether the increase is expected.`
                );
            } else if (trendValue < 0) {
                document.querySelector("#insightExpenseTrendText").textContent =
                    `Expenses decreased by ${percentage.toFixed(1)}% compared with last month.`;

                trendStatus.textContent = "Expenses decreased";
                trendStatus.className = "insight-status good";

                messages.push(
                    `Your recorded expenses are ${percentage.toFixed(1)}% lower than last month.`
                );
            } else {
                document.querySelector("#insightExpenseTrendText").textContent =
                    "Your expenses are unchanged compared with last month.";

                trendStatus.textContent = "No change";
                trendStatus.className = "insight-status";
            }
        } else {
            document.querySelector("#insightExpenseTrendText").textContent =
                "Previous-month expense data is not available for comparison.";

            trendStatus.textContent = "Insufficient data";
            trendStatus.className = "insight-status";
        }

        // 3. Monthly budget
        const budget = Number(settings.budget) || 0;
        const remaining = budget - currentExpenses;

        document.querySelector("#insightBudgetValue").textContent =
            money(Math.abs(remaining));

        const budgetStatus = document.querySelector("#insightBudgetStatus");

        if (budget <= 0) {
            document.querySelector("#insightBudgetText").textContent =
                "Set a monthly budget to track your spending limit.";

            budgetStatus.textContent = "Budget not set";
            budgetStatus.className = "insight-status";
        } else if (remaining >= 0) {
            const used = currentExpenses / budget * 100;

            document.querySelector("#insightBudgetText").textContent =
                `${used.toFixed(1)}% of your ${money(budget)} monthly budget has been used.`;

            budgetStatus.textContent = "Within budget";
            budgetStatus.className = "insight-status good";

            messages.push(
                `You have ${money(remaining)} remaining in your monthly budget.`
            );
        } else {
            document.querySelector("#insightBudgetText").textContent =
                `You have exceeded your ${money(budget)} monthly budget.`;

            budgetStatus.textContent = "Budget exceeded";
            budgetStatus.className = "insight-status warning";

            messages.push(
                `Your recorded expenses exceed the monthly budget by ${money(Math.abs(remaining))}. Review your spending plan.`
            );
        }

        // 4. Savings goal
        const goalTarget = Number(settings.goalTarget) || 0;
        const goalSaved = Number(settings.goalSaved) || 0;

        const goalPercentage = goalTarget > 0
            ? Math.min(100, Math.max(0, goalSaved / goalTarget * 100))
            : 0;

        document.querySelector("#insightGoalValue").textContent =
            `${goalPercentage.toFixed(1)}%`;

        const goalName = settings.goalName || "Savings Goal";

        const goalRemaining = Math.max(0, goalTarget - goalSaved);

        if (goalTarget > 0) {
            document.querySelector("#insightGoalText").textContent =
                `${goalName}: ${money(goalSaved)} saved out of ${money(goalTarget)}.`;

            const goalStatus = document.querySelector("#insightGoalStatus");

            if (goalPercentage >= 100) {
                goalStatus.textContent = "Goal reached";
                goalStatus.className = "insight-status good";

                messages.push(`Congratulations! Your ${goalName} savings goal has been reached.`);
            } else {
                goalStatus.textContent = `${money(goalRemaining)} remaining`;
                goalStatus.className = "insight-status";
            }
        } else {
            document.querySelector("#insightGoalText").textContent =
                "Set a savings target to track your progress.";

            document.querySelector("#insightGoalStatus").textContent =
                "Goal not set";
        }

        // 5. Income and expense observation
        if (currentIncome > 0) {
            const savings = currentIncome - currentExpenses;

            if (savings > 0) {
                messages.push(
                    `Your recorded income is higher than your expenses by ${money(savings)} this month.`
                );
            } else if (savings < 0) {
                messages.push(
                    `Your recorded expenses are higher than your income by ${money(Math.abs(savings))}. Review your monthly cash flow.`
                );
            } else {
                messages.push(
                    "Your recorded income and expenses are equal this month."
                );
            }
        } else {
            messages.push(
                "Add income transactions to get a more complete monthly financial overview."
            );
        }

        // 6. No transactions
        if (!currentItems.length) {
            messages.length = 0;

            messages.push(
                "No transactions have been recorded this month. Add your income and expenses to generate useful insights."
            );
        }

        renderSuggestions(messages);
    }

    // Initial render
    renderInsights();

    // Refresh after application updates
    if (typeof window.refreshApp === "function") {
        const previousRefresh = window.refreshApp;

        window.refreshApp = function (...args) {
            const result = previousRefresh.apply(this, args);
            renderInsights();
            return result;
        };
    }

    console.log("Finova Smart Spending Insights initialized!");
})();

/* ==========================================
   FINOVA - FINANCIAL CALENDAR
========================================== */

(function initFinancialCalendar() {
    "use strict";

    const STORAGE_KEY = "finova_financial_events";

    const style = document.createElement("style");

    style.textContent = `
        .financial-calendar-panel {
            margin-top: 24px;
        }

        .calendar-toolbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            flex-wrap: wrap;
            margin: 20px 0;
        }

        .calendar-navigation {
            display: flex;
            align-items: center;
            gap: 12px;
        }

        .calendar-navigation button,
        .calendar-action-btn {
            border: 1px solid var(--border);
            background: var(--surface);
            color: var(--text);
            border-radius: 9px;
            padding: 10px 13px;
            cursor: pointer;
            font: inherit;
        }

        .calendar-navigation button:hover,
        .calendar-action-btn:hover {
            border-color: var(--primary);
            color: var(--primary);
        }

        .calendar-month-title {
            color: var(--text);
            font-size: 17px;
            font-weight: 700;
            min-width: 145px;
            text-align: center;
        }

        .calendar-grid {
            display: grid;
            grid-template-columns: repeat(7, minmax(0, 1fr));
            gap: 7px;
        }

        .calendar-weekday {
            text-align: center;
            padding: 10px 2px;
            color: var(--muted);
            font-size: 12px;
            font-weight: 700;
        }

        .calendar-day {
            min-height: 92px;
            padding: 9px;
            border: 1px solid var(--border);
            border-radius: 10px;
            background: var(--surface);
            color: var(--text);
            cursor: pointer;
            text-align: left;
            min-width: 0;
            overflow: hidden;
        }

        .calendar-day:hover {
            border-color: var(--primary);
        }

        .calendar-day.empty {
            visibility: hidden;
            pointer-events: none;
        }

        .calendar-day.today {
            border: 2px solid var(--primary);
        }

        .calendar-day.selected {
            background: var(--primary-light);
        }

        .calendar-day-number {
            font-size: 13px;
            font-weight: 700;
            display: block;
            margin-bottom: 7px;
        }

        .calendar-event-dot {
            display: block;
            width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            padding: 3px 5px;
            margin-top: 4px;
            border-radius: 5px;
            background: var(--primary-light);
            color: var(--primary);
            font-size: 10px;
        }

        .calendar-event-dot.paid {
            color: var(--green);
        }

        .calendar-more {
            display: block;
            color: var(--muted);
            font-size: 10px;
            margin-top: 4px;
        }

        .calendar-bottom-grid {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 18px;
            margin-top: 22px;
        }

        .calendar-detail-card {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 14px;
            padding: 19px;
            min-width: 0;
        }

        .calendar-detail-card h3 {
            font-size: 16px;
            color: var(--text);
            margin: 0 0 15px;
        }

        .calendar-event-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 13px 0;
            border-bottom: 1px solid var(--border);
        }

        .calendar-event-item:last-child {
            border-bottom: 0;
        }

        .calendar-event-info {
            min-width: 0;
        }

        .calendar-event-info strong {
            display: block;
            color: var(--text);
            font-size: 13px;
            overflow-wrap: anywhere;
        }

        .calendar-event-info small {
            display: block;
            color: var(--muted);
            font-size: 11px;
            margin-top: 5px;
        }

        .calendar-event-amount {
            color: var(--text);
            font-weight: 700;
            font-size: 13px;
            white-space: nowrap;
        }

        .calendar-event-actions {
            display: flex;
            gap: 6px;
            margin-top: 7px;
        }

        .calendar-event-actions button {
            border: 0;
            background: transparent;
            color: var(--primary);
            cursor: pointer;
            font-size: 11px;
            padding: 3px;
        }

        .calendar-event-actions button.delete {
            color: var(--red);
        }

        .calendar-status {
            display: inline-block;
            padding: 4px 8px;
            border-radius: 20px;
            font-size: 10px;
            font-weight: 700;
            background: var(--bg);
            color: var(--muted);
            margin-top: 5px;
        }

        .calendar-status.paid {
            color: var(--green);
        }

        .calendar-status.pending {
            color: var(--red);
        }

        .calendar-empty {
            color: var(--muted);
            font-size: 13px;
            padding: 12px 0;
        }

        .calendar-modal {
            position: fixed;
            inset: 0;
            z-index: 9999;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 16px;
            background: rgba(0, 0, 0, .55);
        }

        .calendar-modal.active {
            display: flex;
        }

        .calendar-modal-content {
            width: 100%;
            max-width: 440px;
            max-height: 90vh;
            overflow-y: auto;
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 16px;
            padding: 22px;
        }

        .calendar-modal-content h3 {
            color: var(--text);
            margin: 0 0 18px;
        }

        .calendar-form-group {
            margin-bottom: 14px;
        }

        .calendar-form-group label {
            display: block;
            margin-bottom: 7px;
            color: var(--text);
            font-size: 13px;
            font-weight: 600;
        }

        .calendar-form-group input,
        .calendar-form-group select,
        .calendar-form-group textarea {
            width: 100%;
            padding: 11px;
            border: 1px solid var(--border);
            border-radius: 9px;
            background: var(--bg);
            color: var(--text);
            font: inherit;
            outline: none;
        }

        .calendar-form-group input:focus,
        .calendar-form-group select:focus,
        .calendar-form-group textarea:focus {
            border-color: var(--primary);
        }

        .calendar-modal-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 18px;
        }

        .calendar-modal-actions button {
            padding: 10px 15px;
            border-radius: 9px;
            border: 1px solid var(--border);
            cursor: pointer;
            font: inherit;
        }

        .calendar-save-btn {
            background: var(--primary);
            color: white;
            border-color: var(--primary) !important;
        }

        @media(max-width: 650px) {
            .calendar-bottom-grid {
                grid-template-columns: 1fr;
            }

            .calendar-day {
                min-height: 66px;
                padding: 5px;
            }

            .calendar-event-dot {
                font-size: 8px;
                padding: 2px;
            }

            .calendar-weekday {
                font-size: 10px;
            }
        }

        @media(max-width: 400px) {
            .calendar-grid {
                gap: 3px;
            }

            .calendar-day {
                min-height: 57px;
            }

            .calendar-day-number {
                font-size: 11px;
            }

            .calendar-event-dot {
                font-size: 7px;
            }
        }
    `;

    document.head.appendChild(style);

    // Main section
    const section = document.createElement("section");

    section.id = "financialCalendar";
    section.className = "panel financial-calendar-panel";

    section.innerHTML = `
        <div class="panel-header">
            <div>
                <h3>
                    <i class="fa-solid fa-calendar-days"></i>
                    Financial Calendar
                </h3>
                <p>Manage your bills, payments and important financial dates.</p>
            </div>

            <button class="primary-btn" id="calendarAddEventBtn" type="button">
                <i class="fa-solid fa-plus"></i>
                Add Event
            </button>
        </div>

        <div class="calendar-toolbar">
            <div class="calendar-navigation">
                <button type="button" id="calendarPreviousMonth" aria-label="Previous month">
                    <i class="fa-solid fa-chevron-left"></i>
                </button>

                <span class="calendar-month-title" id="calendarMonthTitle"></span>

                <button type="button" id="calendarNextMonth" aria-label="Next month">
                    <i class="fa-solid fa-chevron-right"></i>
                </button>
            </div>

            <button type="button" class="calendar-action-btn" id="calendarTodayBtn">
                Today
            </button>
        </div>

        <div class="calendar-grid" id="financialCalendarGrid"></div>

        <div class="calendar-bottom-grid">
            <div class="calendar-detail-card">
                <h3 id="calendarSelectedDateTitle">Selected Date</h3>
                <div id="calendarSelectedEvents"></div>
            </div>

            <div class="calendar-detail-card">
                <h3>
                    <i class="fa-solid fa-bell"></i>
                    Upcoming Payments
                </h3>
                <div id="calendarUpcomingEvents"></div>
            </div>
        </div>
    `;

    const reports = document.querySelector("#monthlyReports");
    const main = document.querySelector("main");

    if (reports?.parentElement) {
        reports.parentElement.insertBefore(section, reports);
    } else if (main) {
        main.appendChild(section);
    } else {
        console.error("Financial Calendar: main element not found.");
        return;
    }

    // Event modal
    const modal = document.createElement("div");

    modal.id = "financialEventModal";
    modal.className = "calendar-modal";

    modal.innerHTML = `
        <div class="calendar-modal-content">
            <h3 id="calendarModalTitle">Add Financial Event</h3>

            <form id="financialEventForm">
                <div class="calendar-form-group">
                    <label for="calendarEventTitle">Event Title</label>
                    <input
                        type="text"
                        id="calendarEventTitle"
                        maxlength="80"
                        placeholder="e.g. Electricity Bill"
                        required
                    >
                </div>

                <div class="calendar-form-group">
                    <label for="calendarEventAmount">Amount (₹)</label>
                    <input
                        type="number"
                        id="calendarEventAmount"
                        min="0"
                        max="1000000000000"
                        step="0.01"
                        placeholder="Enter amount"
                        required
                    >
                </div>

                <div class="calendar-form-group">
                    <label for="calendarEventCategory">Category</label>
                    <select id="calendarEventCategory" required>
                        <option value="Bills">Bills</option>
                        <option value="Rent">Rent</option>
                        <option value="EMI">EMI</option>
                        <option value="Subscription">Subscription</option>
                        <option value="Other">Other</option>
                    </select>
                </div>

                <div class="calendar-form-group">
                    <label for="calendarEventDate">Due Date</label>
                    <input type="date" id="calendarEventDate" required>
                </div>

                <div class="calendar-form-group">
                    <label for="calendarEventNotes">Notes (Optional)</label>
                    <textarea
                        id="calendarEventNotes"
                        rows="3"
                        maxlength="250"
                        placeholder="Add additional information..."
                    ></textarea>
                </div>

                <div class="calendar-modal-actions">
                    <button type="button" id="calendarCancelBtn">Cancel</button>

                    <button type="submit" class="calendar-save-btn">
                        Save Event
                    </button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);

    const $ = selector => document.querySelector(selector);

    let events = loadEvents();
    let selectedDate = getLocalDate();
    let displayedDate = new Date();

    displayedDate.setDate(1);

    let editingId = null;

    function getLocalDate(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function loadEvents() {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);

            if (!stored) return [];

            const parsed = JSON.parse(stored);

            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.error("Could not load calendar events:", error);
            return [];
        }
    }

    function saveEvents() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
            return true;
        } catch (error) {
            console.error("Could not save calendar events:", error);

            if (typeof showToast === "function") {
                showToast("Unable to save calendar event. Check browser storage.");
            }

            return false;
        }
    }

    // Combine saved calendar events with the app's real transactions.
    // Transactions are displayed read-only; they are not copied into calendar storage.
    function getCalendarItems() {
        const transactionItems = Array.isArray(transactions)
            ? transactions
                .filter(item => item && /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || "")))
                .filter(item => {
                    // A paid recurring payment already has a calendar event.
                    // Hide its matching transaction here to avoid showing it twice.
                    if (!item.recurringId) return true;
                    return !events.some(event =>
                        event.paid &&
                        String(event.recurringId || "") === String(item.recurringId) &&
                        event.date === (item.recurringDate || item.date)
                    );
                })
                .map(item => ({
                    id: `transaction-${item.id}`,
                    title: item.title || item.description || "Transaction",
                    amount: Number(item.amount) || 0,
                    category: item.category || "Other",
                    date: item.date,
                    paid: true,
                    isTransaction: true,
                    transactionType: item.type,
                    notes: item.type === "income" ? "Income transaction" : "Expense transaction"
                }))
            : [];

        return [...events, ...transactionItems];
    }

    function formatMoney(amount) {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 2
        }).format(Number(amount) || 0);
    }

    function formatDate(date) {
        return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function showMessage(message) {
        if (typeof showToast === "function") {
            showToast(message);
        } else {
            showToast(message);
        }
    }

    function createId() {
        return Date.now().toString(36) +
            Math.random().toString(36).slice(2, 8);
    }

    function closeModal() {
        modal.classList.remove("active");
        editingId = null;
        $("#financialEventForm").reset();
    }

    function openModal(date = selectedDate, event = null) {
        editingId = event ? event.id : null;

        $("#calendarModalTitle").textContent =
            event ? "Edit Financial Event" : "Add Financial Event";

        $("#calendarEventTitle").value = event?.title || "";
        $("#calendarEventAmount").value = event?.amount ?? "";
        $("#calendarEventCategory").value = event?.category || "Bills";
        $("#calendarEventDate").value = event?.date || date;
        $("#calendarEventNotes").value = event?.notes || "";

        modal.classList.add("active");
        $("#calendarEventTitle").focus();
    }

    function renderCalendar() {
        const year = displayedDate.getFullYear();
        const month = displayedDate.getMonth();

        $("#calendarMonthTitle").textContent =
            displayedDate.toLocaleDateString("en-IN", {
                month: "long",
                year: "numeric"
            });

        const grid = $("#financialCalendarGrid");
        grid.replaceChildren();

        const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

        weekdays.forEach(day => {
            const element = document.createElement("div");
            element.className = "calendar-weekday";
            element.textContent = day;
            grid.appendChild(element);
        });

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        for (let i = 0; i < firstDay; i++) {
            const empty = document.createElement("div");
            empty.className = "calendar-day empty";
            grid.appendChild(empty);
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const date = getLocalDate(new Date(year, month, day));

            const dayEvents = getCalendarItems().filter(event => event.date === date);

            const button = document.createElement("button");
            button.type = "button";
            button.className = "calendar-day";

            if (date === getLocalDate()) {
                button.classList.add("today");
            }

            if (date === selectedDate) {
                button.classList.add("selected");
            }

            const number = document.createElement("span");
            number.className = "calendar-day-number";
            number.textContent = day;

            button.appendChild(number);

            dayEvents.slice(0, 2).forEach(event => {
                const dot = document.createElement("span");

                dot.className = "calendar-event-dot";

                if (event.paid) {
                    dot.classList.add("paid");
                }

                dot.textContent = event.title;

                button.appendChild(dot);
            });

            if (dayEvents.length > 2) {
                const more = document.createElement("span");
                more.className = "calendar-more";
                more.textContent = `+${dayEvents.length - 2} more`;

                button.appendChild(more);
            }

            button.addEventListener("click", () => {
                selectedDate = date;
                renderCalendar();
                renderSelectedEvents();
            });

            grid.appendChild(button);
        }

        renderSelectedEvents();
        renderUpcomingEvents();
    }

    function createEventItem(event) {
        const wrapper = document.createElement("div");
        wrapper.className = "calendar-event-item";

        const info = document.createElement("div");
        info.className = "calendar-event-info";

        const title = document.createElement("strong");
        title.textContent = event.title;

        const details = document.createElement("small");
        details.textContent =
            `${event.category} · ${formatDate(event.date)}`;

        const status = document.createElement("span");
        status.className = `calendar-status ${event.isTransaction ? "paid" : (event.paid ? "paid" : "pending")}`;

        status.textContent = event.isTransaction
            ? (event.transactionType === "income" ? "Income" : "Expense")
            : event.isRecurringSchedule
                ? "Scheduled"
                : (event.paid ? "Paid" : "Pending");

        info.append(title, details, status);

        if (event.notes) {
            const notes = document.createElement("small");
            notes.textContent = event.notes;
            info.appendChild(notes);
        }

        const right = document.createElement("div");

        const amount = document.createElement("strong");
        amount.className = "calendar-event-amount";
        amount.textContent = formatMoney(event.amount);

        right.appendChild(amount);

        const actions = document.createElement("div");
        actions.className = "calendar-event-actions";

        if (event.isTransaction) {
            wrapper.classList.add("calendar-transaction-item");
            wrapper.append(info, right);
            return wrapper;
        }

        if (event.isRecurringSchedule) {
            const markPaidButton = document.createElement("button");
            markPaidButton.type = "button";
            markPaidButton.className = "recurring-paid-btn";
            markPaidButton.textContent = "Mark Paid";
            markPaidButton.setAttribute("aria-label", `Mark ${event.title} paid`);
            markPaidButton.addEventListener("click", () => {
                markRecurringPaymentPaid(event.scheduleId);
            });

            const editScheduleButton = document.createElement("button");
            editScheduleButton.type = "button";
            editScheduleButton.textContent = "Edit Schedule";
            editScheduleButton.addEventListener("click", () => {
                const schedule = recurringTransactions.find(item =>
                    String(item.id) === String(event.scheduleId)
                );
                if (schedule) openRecurringModal(schedule);
            });

            actions.append(markPaidButton, editScheduleButton);
            right.append(actions);
            wrapper.append(info, right);
            return wrapper;
        }

        const statusButton = document.createElement("button");
        statusButton.type = "button";
        statusButton.textContent = event.paid ? "Mark Pending" : "Mark Paid";

        statusButton.addEventListener("click", () => {
            togglePaid(event.id);
        });

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = "Edit";

        editButton.addEventListener("click", () => {
            openModal(event.date, event);
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteEvent(event.id);
        });

        actions.append(statusButton, editButton, deleteButton);
        right.append(actions);

        wrapper.append(info, right);

        return wrapper;
    }

    function renderSelectedEvents() {
        const container = $("#calendarSelectedEvents");

        container.replaceChildren();

        $("#calendarSelectedDateTitle").textContent =
            formatDate(selectedDate);

        const selectedEvents = getCalendarItems()
            .filter(event => event.date === selectedDate)
            .sort((a, b) => a.title.localeCompare(b.title));

        if (!selectedEvents.length) {
            const empty = document.createElement("p");
            empty.className = "calendar-empty";
            empty.textContent = "No events scheduled for this date.";

            container.appendChild(empty);
            return;
        }

        selectedEvents.forEach(event => {
            container.appendChild(createEventItem(event));
        });
    }

    function renderUpcomingEvents() {
        const container = $("#calendarUpcomingEvents");

        container.replaceChildren();

        const today = getLocalDate();

        const upcoming = financeUtils.getUpcomingPayments(
            events,
            recurringTransactions,
            today
        )
            .slice(0, 7);

        if (!upcoming.length) {
            const empty = document.createElement("p");
            empty.className = "calendar-empty";
            empty.textContent = "No pending upcoming payments.";

            container.appendChild(empty);
            return;
        }

        const tableWrapper = document.createElement("div");
        tableWrapper.className = "calendar-upcoming-table-wrap";

        const table = document.createElement("table");
        table.className = "calendar-upcoming-table";
        table.innerHTML = `
            <thead>
                <tr>
                    <th scope="col">DUE DATE</th>
                    <th scope="col">PAYMENT</th>
                    <th scope="col">AMOUNT</th>
                    <th scope="col">ACTIONS</th>
                </tr>
            </thead>
        `;

        const tbody = document.createElement("tbody");
        upcoming.forEach(event => {
            const row = document.createElement("tr");

            const dateCell = document.createElement("td");
            dateCell.textContent = formatDate(event.date);

            const paymentCell = document.createElement("td");
            const paymentName = document.createElement("strong");
            paymentName.textContent = event.title;
            const paymentDetails = document.createElement("small");
            paymentDetails.textContent = event.category;
            const status = document.createElement("span");
            status.className = `calendar-status ${event.isRecurringSchedule ? "scheduled" : "pending"}`;
            status.textContent = event.isRecurringSchedule ? "Scheduled" : "Pending";
            paymentCell.append(paymentName, paymentDetails, status);

            const amountCell = document.createElement("td");
            amountCell.className = "calendar-event-amount";
            amountCell.textContent = formatMoney(event.amount);

            const actionCell = document.createElement("td");
            const actions = document.createElement("div");
            actions.className = "calendar-event-actions";

            const markPaidButton = document.createElement("button");
            markPaidButton.type = "button";
            markPaidButton.textContent = "Mark Paid";
            markPaidButton.setAttribute("aria-label", `Mark ${event.title} paid`);
            markPaidButton.addEventListener("click", () => {
                if (event.isRecurringSchedule) {
                    markRecurringPaymentPaid(event.scheduleId);
                } else {
                    togglePaid(event.id);
                }
            });
            actions.appendChild(markPaidButton);

            if (event.isRecurringSchedule) {
                const editButton = document.createElement("button");
                editButton.type = "button";
                editButton.textContent = "Edit";
                editButton.setAttribute("aria-label", `Edit ${event.title} schedule`);
                editButton.addEventListener("click", () => {
                    const schedule = recurringTransactions.find(item =>
                        String(item.id) === String(event.scheduleId)
                    );
                    if (schedule) openRecurringModal(schedule);
                });
                actions.appendChild(editButton);
            } else {
                const editButton = document.createElement("button");
                editButton.type = "button";
                editButton.textContent = "Edit";
                editButton.setAttribute("aria-label", `Edit ${event.title}`);
                editButton.addEventListener("click", () => openModal(event.date, event));

                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.className = "delete";
                deleteButton.textContent = "Delete";
                deleteButton.setAttribute("aria-label", `Delete ${event.title}`);
                deleteButton.addEventListener("click", () => deleteEvent(event.id));

                actions.append(editButton, deleteButton);
            }

            actionCell.appendChild(actions);
            row.append(dateCell, paymentCell, amountCell, actionCell);
            tbody.appendChild(row);
        });

        table.appendChild(tbody);
        tableWrapper.appendChild(table);
        container.appendChild(tableWrapper);
    }

    function togglePaid(id) {
        const event = events.find(item => item.id === id);

        if (!event) return;

        event.paid = !event.paid;

        if (!saveEvents()) {
            event.paid = !event.paid;
            return;
        }

        renderCalendar();
        showMessage(event.paid ? "Payment marked as paid!" : "Payment marked as pending.");
    }

    function deleteEvent(id) {
        const event = events.find(item => item.id === id);

        if (!event) return;
        openConfirm(`Delete "${event.title}"?`, () => {
            const oldEvents = events;
            events = events.filter(item => item.id !== id);

            if (!saveEvents()) {
                events = oldEvents;
                return;
            }

            renderCalendar();
            showMessage("Financial event deleted.");
        });
    }

    // Add event
    $("#calendarAddEventBtn").addEventListener("click", () => {
        openModal(selectedDate);
    });

    // Form submission
    $("#financialEventForm").addEventListener("submit", event => {
        event.preventDefault();

        const title = $("#calendarEventTitle").value.trim();
        const amount = Number($("#calendarEventAmount").value);
        const category = $("#calendarEventCategory").value;
        const date = $("#calendarEventDate").value;
        const notes = $("#calendarEventNotes").value.trim();

        if (!title || title.length > 80) {
            showMessage("Enter a valid event title.");
            return;
        }

        if (!Number.isFinite(amount) || amount < 0 || amount > 1000000000000) {
            showMessage("Enter a valid amount.");
            return;
        }

        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            showMessage("Select a valid date.");
            return;
        }

        const validCategories = [
            "Bills",
            "Rent",
            "EMI",
            "Subscription",
            "Other"
        ];

        if (!validCategories.includes(category)) {
            showMessage("Select a valid category.");
            return;
        }

        const previousEvents = events.map(item => ({ ...item }));

        if (editingId) {
            const existing = events.find(item => item.id === editingId);

            if (!existing) return;

            Object.assign(existing, {
                title,
                amount,
                category,
                date,
                notes
            });
        } else {
            events.push({
                id: createId(),
                title,
                amount,
                category,
                date,
                notes,
                paid: false
            });
        }

        if (!saveEvents()) {
            events = previousEvents;
            return;
        }

        selectedDate = date;
        displayedDate = new Date(date + "T00:00:00");
        displayedDate.setDate(1);

        closeModal();
        renderCalendar();

        showMessage(editingId
            ? "Event updated successfully!"
            : "Financial event added successfully!");
    });

    // Close modal
    $("#calendarCancelBtn").addEventListener("click", closeModal);

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeModal();
        }
    });

    // Month navigation
    $("#calendarPreviousMonth").addEventListener("click", () => {
        displayedDate.setMonth(displayedDate.getMonth() - 1);
        renderCalendar();
    });

    $("#calendarNextMonth").addEventListener("click", () => {
        displayedDate.setMonth(displayedDate.getMonth() + 1);
        renderCalendar();
    });

    $("#calendarTodayBtn").addEventListener("click", () => {
        const today = new Date();

        selectedDate = getLocalDate(today);
        displayedDate = new Date(today.getFullYear(), today.getMonth(), 1);

        renderCalendar();
    });

    // Navigation link
    const firstNav = document.querySelector(".nav-link");

    if (firstNav?.parentElement) {
        const nav = document.createElement("a");

        nav.href = "#financialCalendar";
        nav.className = "nav-link";

        nav.innerHTML = `
            <i class="fa-solid fa-calendar-days"></i>
            <span>Financial Calendar</span>
        `;

        firstNav.parentElement.appendChild(nav);

        nav.addEventListener("click", event => {
            event.preventDefault();

            document.querySelectorAll(".nav-link").forEach(link => {
                link.classList.remove("active");
            });

            nav.classList.add("active");

            section.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            if (window.innerWidth <= 760) {
                document.querySelector("#sidebar")?.classList.remove("open");
            }
        });
    }

    renderCalendar();
    window.addEventListener("finova:calendar-updated", () => {
        events = loadEvents();
        renderCalendar();
    });

    // Refresh the calendar whenever the main app refreshes its transaction data.
    if (typeof window.refreshApp === "function") {
        const previousRefreshApp = window.refreshApp;

        window.refreshApp = function (...args) {
            const result = previousRefreshApp.apply(this, args);
            renderCalendar();
            return result;
        };
    }

    console.log("Finova Financial Calendar initialized!");
})();
