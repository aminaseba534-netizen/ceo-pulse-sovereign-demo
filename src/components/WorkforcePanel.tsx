import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CashFlowEntry,
  CurrencyCode,
  Department,
  Employee,
  EmployeeStatus,
  FinancialSnapshot,
  LanguageCode,
  Organization,
  TeamRole,
} from '../types';
import { convertCurrency, formatFullMoney, formatMoney, translations } from '../i18n';
import { isGuestDemoToken } from '../lib/guestDemoData';

interface Props {
  org: Organization;
  departments: Department[];
  employees: Employee[];
  cashFlowEntries: CashFlowEntry[];
  displayCurrency: CurrencyCode;
  lang: LanguageCode;
  token: string;
  onDepartmentAdded: (dept: Department) => void;
  onDepartmentDeleted: (id: string) => void;
  onEmployeeAdded: (emp: Employee, updatedSnapshot?: FinancialSnapshot | null) => void;
  onEmployeeDeleted: (id: string, updatedSnapshot?: FinancialSnapshot | null) => void;
  onRoleChanged: (updatedOrg: Organization) => void;
}

export const WorkforcePanel: React.FC<Props> = ({
  org,
  departments,
  employees,
  cashFlowEntries,
  displayCurrency,
  lang,
  token,
  onDepartmentAdded,
  onDepartmentDeleted,
  onEmployeeAdded,
  onEmployeeDeleted,
  onRoleChanged,
}) => {
  const t = translations[lang];

  const [deptName, setDeptName] = useState('');
  const [deptHead, setDeptHead] = useState('');
  const [deptBudget, setDeptBudget] = useState('120000');
  const [savingDept, setSavingDept] = useState(false);

  const [empName, setEmpName] = useState('');
  const [empRole, setEmpRole] = useState('');
  const [empDeptId, setEmpDeptId] = useState('');
  const [empSalary, setEmpSalary] = useState('18000');
  const [empPerf, setEmpPerf] = useState('92');
  const [empStatus, setEmpStatus] = useState<EmployeeStatus>('active');
  const [savingEmp, setSavingEmp] = useState(false);

  const [savingRole, setSavingRole] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const orgDepartments = useMemo(
    () => departments.filter((d) => d.org_id === org.id),
    [departments, org.id]
  );
  const orgEmployees = useMemo(
    () => employees.filter((e) => e.org_id === org.id),
    [employees, org.id]
  );
  const orgExpenses = useMemo(
    () => cashFlowEntries.filter((c) => c.org_id === org.id && c.type === 'expense'),
    [cashFlowEntries, org.id]
  );

  const totalActivePayroll = useMemo(
    () =>
      orgEmployees
        .filter((e) => e.status === 'active')
        .reduce((sum, e) => sum + e.monthly_salary, 0),
    [orgEmployees]
  );

  const deptMap = useMemo(() => {
    const map = new Map<string, Department>();
    for (const d of orgDepartments) map.set(d.id, d);
    return map;
  }, [orgDepartments]);

  const handleRoleUpdate = async (nextRole: TeamRole) => {
    if (isGuestDemoToken(token)) {
      onRoleChanged({ ...org, team_role: nextRole });
      return;
    }
    setSavingRole(true);
    setError(null);
    try {
      const res = await fetch('/api/org/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ org_id: org.id, team_role: nextRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update team permission profile.');
        return;
      }
      if (data.organization) {
        onRoleChanged(data.organization);
      }
    } catch {
      setError('Network error updating team role.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim() || !deptHead.trim()) return;
    if (isGuestDemoToken(token)) {
      onDepartmentAdded({
        id: `guest-dept-${Date.now()}`,
        org_id: org.id,
        name: deptName.trim(),
        head_name: deptHead.trim(),
        monthly_budget: Number(deptBudget) || 0,
        created_at: new Date().toISOString(),
      });
      setDeptName('');
      setDeptHead('');
      return;
    }
    setSavingDept(true);
    setError(null);
    try {
      const res = await fetch('/api/departments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          org_id: org.id,
          name: deptName.trim(),
          head_name: deptHead.trim(),
          monthly_budget: Number(deptBudget) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to create department.');
        return;
      }
      onDepartmentAdded(data.department);
      setDeptName('');
      setDeptHead('');
    } catch {
      setError('Network error creating department.');
    } finally {
      setSavingDept(false);
    }
  };

  const handleDeleteDepartment = async (id: string) => {
    if (isGuestDemoToken(token)) {
      onDepartmentDeleted(id);
      return;
    }
    try {
      const res = await fetch(`/api/departments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) onDepartmentDeleted(id);
    } catch {
      setError('Failed to delete department.');
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || !empRole.trim()) return;
    if (isGuestDemoToken(token)) {
      onEmployeeAdded(
        {
          id: `guest-emp-${Date.now()}`,
          org_id: org.id,
          department_id: empDeptId || orgDepartments[0]?.id || null,
          name: empName.trim(),
          role: empRole.trim(),
          monthly_salary: Number(empSalary) || 0,
          performance_score: Number(empPerf) || 85,
          status: empStatus,
          created_at: new Date().toISOString(),
        },
        null
      );
      setEmpName('');
      setEmpRole('');
      return;
    }
    setSavingEmp(true);
    setError(null);
    try {
      const res = await fetch('/api/employees', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          org_id: org.id,
          department_id: empDeptId || orgDepartments[0]?.id || null,
          name: empName.trim(),
          role: empRole.trim(),
          monthly_salary: Number(empSalary) || 0,
          performance_score: Number(empPerf) || 85,
          status: empStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to add employee.');
        return;
      }
      onEmployeeAdded(data.employee, data.updatedSnapshot);
      setEmpName('');
      setEmpRole('');
    } catch {
      setError('Network error adding employee.');
    } finally {
      setSavingEmp(false);
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    if (isGuestDemoToken(token)) {
      onEmployeeDeleted(id, null);
      return;
    }
    try {
      const res = await fetch(
        `/api/employees/${encodeURIComponent(id)}?org_id=${encodeURIComponent(org.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (res.ok) {
        onEmployeeDeleted(id, data.updatedSnapshot);
      }
    } catch {
      setError('Failed to remove employee.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Auto Payroll Feed Card */}
      <div className="sovereign-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-white">{t.workforceTitle}</h2>
          <p className="text-xs text-slate-400">{t.workforceSubtitle}</p>
        </div>

        <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-end">
          <div className="text-[11px] font-medium text-cyan-300">{t.empPayrollTotal}</div>
          <div className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
            {formatFullMoney(
              convertCurrency(totalActivePayroll, org.currency, displayCurrency),
              displayCurrency
            )}
          </div>
        </div>
      </div>

      {/* Team Permission Roles Settings */}
      <section className="sovereign-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-cyan-400" />
          <h3 className="font-display text-sm font-semibold text-white">{t.teamRoleTitle}</h3>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {(
            [
              { id: 'general_manager', label: t.roleGeneralManager },
              { id: 'accountant', label: t.roleAccountant },
              { id: 'hr', label: t.roleHr },
            ] as Array<{ id: TeamRole; label: string }>
          ).map((r) => {
            const active = org.team_role === r.id;
            return (
              <button
                key={r.id}
                type="button"
                disabled={savingRole}
                onClick={() => handleRoleUpdate(r.id)}
                className={`min-h-[44px] rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors text-start ${
                  active
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Departments & Monthly Budgets */}
      <section className="sovereign-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-base font-semibold text-white">{t.deptSectionTitle}</h3>
        </div>

        <form onSubmit={handleAddDepartment} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder={t.deptNameLabel}
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder={t.deptHeadLabel}
            value={deptHead}
            onChange={(e) => setDeptHead(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <input
            type="number"
            min="0"
            step="any"
            required
            placeholder={`${t.deptBudgetLabel} (${org.currency})`}
            value={deptBudget}
            onChange={(e) => setDeptBudget(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 font-mono text-xs text-white tabular-nums focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingDept}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{t.deptAddBtn}</span>
          </button>
        </form>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {orgDepartments.map((dept) => {
            const deptPayroll = orgEmployees
              .filter((e) => e.department_id === dept.id && e.status === 'active')
              .reduce((s, e) => s + e.monthly_salary, 0);
            const deptCashSpend = orgExpenses
              .filter((c) => c.department_id === dept.id)
              .reduce((s, c) => s + c.amount, 0);
            const totalSpend = deptPayroll + deptCashSpend;
            const utilPct = dept.monthly_budget > 0 ? (totalSpend / dept.monthly_budget) * 100 : 0;
            const isOverAlert = utilPct > 85;

            return (
              <div
                key={dept.id}
                className={`rounded-xl border p-4 space-y-2.5 ${
                  isOverAlert
                    ? 'border-rose-500/45 bg-rose-950/20'
                    : 'border-white/10 bg-[#070B14]/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <span>{dept.name}</span>
                      {isOverAlert && <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {t.deptHeadLabel}: {dept.head_name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDepartment(dept.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                    title="Delete Department"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-slate-400">{t.deptUtilization}</span>
                  <span className={isOverAlert ? 'font-bold text-rose-300' : 'text-cyan-300'}>
                    {formatMoney(
                      convertCurrency(totalSpend, org.currency, displayCurrency),
                      displayCurrency,
                      lang
                    )}{' '}
                    /{' '}
                    {formatMoney(
                      convertCurrency(dept.monthly_budget, org.currency, displayCurrency),
                      displayCurrency,
                      lang
                    )}{' '}
                    ({Math.round(utilPct)}%)
                  </span>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all ${
                      utilPct >= 100
                        ? 'bg-rose-500'
                        : isOverAlert
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.min(100, Math.round(utilPct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Employees Directory & Auto-Payroll Burn */}
      <section className="sovereign-card rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-cyan-400" />
          <h3 className="font-display text-base font-semibold text-white">{t.empSectionTitle}</h3>
        </div>

        <form onSubmit={handleAddEmployee} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            required
            placeholder={t.empNameLabel}
            value={empName}
            onChange={(e) => setEmpName(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder={t.empRoleLabel}
            value={empRole}
            onChange={(e) => setEmpRole(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <select
            value={empDeptId}
            onChange={(e) => setEmpDeptId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
          >
            <option value="">{t.unassignedDept}</option>
            {orgDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            step="any"
            required
            placeholder={`${t.empSalaryLabel} (${org.currency})`}
            value={empSalary}
            onChange={(e) => setEmpSalary(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-3.5 py-2 font-mono text-xs text-white tabular-nums focus:border-cyan-500 focus:outline-none"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              max="100"
              required
              title={t.empPerfLabel}
              placeholder="%"
              value={empPerf}
              onChange={(e) => setEmpPerf(e.target.value)}
              className="w-20 min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-2.5 py-2 font-mono text-xs text-white tabular-nums focus:border-cyan-500 focus:outline-none"
            />
            <select
              value={empStatus}
              onChange={(e) => setEmpStatus(e.target.value as EmployeeStatus)}
              className="flex-1 min-h-[44px] rounded-xl border border-white/12 bg-[#070B14] px-2.5 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
            >
              <option value="active">{t.empStatusActive}</option>
              <option value="on_leave">{t.empStatusLeave}</option>
              <option value="inactive">{t.empStatusInactive}</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={savingEmp}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            <span>{t.empAddBtn}</span>
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-3 px-3 text-start font-medium">{t.empNameLabel}</th>
                <th className="py-3 px-3 text-start font-medium">{t.empRoleLabel}</th>
                <th className="py-3 px-3 text-start font-medium">{t.empDeptLabel}</th>
                <th className="py-3 px-3 text-start font-medium">{t.empSalaryLabel}</th>
                <th className="py-3 px-3 text-start font-medium">{t.empPerfLabel}</th>
                <th className="py-3 px-3 text-start font-medium">{t.empStatusLabel}</th>
                <th className="py-3 px-3 text-end font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {orgEmployees.map((emp) => {
                const dept = emp.department_id ? deptMap.get(emp.department_id) : undefined;
                return (
                  <tr key={emp.id} className="border-b border-white/6 hover:bg-white/[0.02]">
                    <td className="py-3 px-3 font-semibold text-white whitespace-nowrap">{emp.name}</td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{emp.role}</td>
                    <td className="py-3 px-3 text-slate-400 whitespace-nowrap">
                      {dept ? dept.name : t.unassignedDept}
                    </td>
                    <td className="py-3 px-3 font-mono text-cyan-300 tabular-nums whitespace-nowrap">
                      {formatFullMoney(
                        convertCurrency(emp.monthly_salary, org.currency, displayCurrency),
                        displayCurrency
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          emp.performance_score >= 85
                            ? 'text-emerald-400'
                            : emp.performance_score >= 65
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }
                      >
                        {emp.performance_score}%
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          emp.status === 'active'
                            ? 'text-emerald-400'
                            : emp.status === 'on_leave'
                            ? 'text-amber-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {emp.status === 'active'
                          ? t.empStatusActive
                          : emp.status === 'on_leave'
                          ? t.empStatusLeave
                          : t.empStatusInactive}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-end">
                      <button
                        type="button"
                        onClick={() => handleDeleteEmployee(emp.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                        title="Remove Employee"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
