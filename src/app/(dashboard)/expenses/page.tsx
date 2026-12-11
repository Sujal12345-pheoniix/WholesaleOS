import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { ExpenseForm } from "@/components/forms/expense-form";
import { DeleteExpenseButton } from "@/components/expenses/delete-expense-button";
import { formatDate, formatInr } from "@/lib/money/display";
import { listRecentExpenses, type ExpenseRow } from "@/lib/expenses/queries";

export default async function ExpensesPage() {
  const expenses = await listRecentExpenses();

  const columns: Column<ExpenseRow>[] = [
    { key: "date", header: "Date", cell: (e) => formatDate(e.expense_date) },
    { key: "category", header: "Category", cell: (e) => e.category },
    { key: "description", header: "Description", cell: (e) => e.description, className: "max-w-xs" },
    { key: "amount", header: "Amount", cell: (e) => formatInr(e.amount), className: "tabular-nums" },
    { key: "actions", header: "", cell: (e) => <DeleteExpenseButton expenseId={e.id} /> },
  ];

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Running costs of the business. They reduce net profit, not gross profit."
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Add an expense</CardTitle>
            <CardDescription>Transport, labour, rent, packaging and the like.</CardDescription>
          </CardHeader>
          <CardContent>
            <ExpenseForm />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent expenses</CardTitle>
            <CardDescription>The latest 200 entries.</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              caption="Recent expenses"
              columns={columns}
              rows={expenses}
              getRowId={(e) => e.id}
              emptyTitle="No expenses yet"
              emptyDescription="Record what the business spends so net profit is accurate."
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
