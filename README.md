# QubeSpace LLP · OrbitPeople HRMS

A browser-local HRMS demonstration built with React, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, and React Router. The workspace starts on the Super Admin dashboard with 36 fictional employees. Sample attendance, requests, and holidays are dated relative to the day the demo is initialized.

## Run locally

Use Node.js 22 and npm. From the project folder:

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Open the localhost URL printed by Vite. Run `npm test` for workflow checks and `npm run build` for TypeScript checking and the production bundle. Use `npm run preview` to serve the bundle locally. Hash routes work on a static host.

In the supplied Windows workspace, a project-local runtime is available. In PowerShell:

```powershell
$env:Path = (Resolve-Path '.tools/node-v22.16.0-win-x64').Path + ';' + $env:Path
npm.cmd run dev -- --host 127.0.0.1
```

## Demo roles

Open the profile menu at the top right to switch roles or open **Demo login**. You can also open `/#/login` directly.

| Role             | Demo responsibilities                                                             |
| ---------------- | --------------------------------------------------------------------------------- |
| Super Admin      | All workspaces, approvals, configuration, and reset                               |
| HR Admin         | People records, onboarding, appraisals, payroll preparation, and exit clearance   |
| Manager          | Attendance corrections, leave, shifts, timesheets, claims, and resignations       |
| Employee         | Personal attendance, leave, expenses, timesheets, learning, support, and payslips |
| Finance Admin    | Payroll approval, claim review, reimbursement, and reports                        |
| Recruiter        | Job openings, candidates, interviews, offers, and onboarding                      |
| CEO / Management | Workforce overview, directory, performance, payroll summaries, and reports        |

## Client walkthrough

1. **Leave** — As Employee, open Leave and save a leave request. Switch to Manager, open the pending request, and approve or reject it. Switch back to Employee to see the notification, history, and adjusted balance. Approved leave uses the weekend and holiday rules in Administration → Company. Half-day requests charge 0.5 days; overlapping approved entries are capped at one day per employee per date.
2. **Hiring** — As Recruiter, create an opening in Recruitment → Jobs and add a candidate from Pipeline. Drag the candidate to Interview to schedule the meeting, then Selected and Offered to preview the offer. Move to Hired to create the onboarding record. Complete the checklist, allocate equipment, and activate the employee.
3. **Attendance** — The Employee persona begins without a clock entry today. Check in, observe the timer, then check out. The daily register and dashboard update. Submit corrections from the Corrections tab for manager review.
4. **Expenses** — Submit a claim as Employee with an optional sample JPG or PNG receipt. Approve as Manager and then Finance Admin. Use Reimburse to record payment.
5. **Payroll** — As HR Admin, process a new month. Open the run to review individual calculations. Approve as Finance Admin. Switch to Employee and open the approved payslip to print it.
6. **Exit** — Submit a resignation as Employee. Approve as Manager and then HR Admin. Clear assets and department obligations, calculate the sample settlement, and finalize to deactivate the employee.
7. **Operations** — Use the remaining modules to track goals, ratings and increments, weekly time and shifts, asset returns, course progress and certificates, and help desk comments. Reports offers date filters and CSV download. Administration contains organization settings, leave policies, navigation permissions, approval routing, and audit history.

## Workforce analytics and employee profiles

The dashboard displays one full-width report at a time. Select a report and visualization, filter employees or departments, or open the chart fullscreen. Monthly attendance counts employee-days. The yearly leave trend always shows January through December of the selected year. Leave balances use paid entitlements and approved leave through the reporting end date. Reports → Leave analytics includes a monthly breakdown, an employee or department yearly matrix, balances, and filtered CSV, Excel and printable PDF output.

Employees → Directory includes location pills, department and status filters, sortable columns, CSV import with preview, and a recoverable Deleted employees view. Manage opens the full-page employee profile. HR administrators can edit details, upload fictional document images and exercise simulated credential and device actions. Administration → Departments manages the shared department master.

Existing demo workspaces are migrated in place to the revised department master and QubeSpace LLP company identity. Employee IDs, custom departments, transaction links and role names are retained. Seeded historical attendance and leave entries cover a full past calendar year and the current year to date.

### Detailed leave workbooks

Dashboard, Leave Management and Reports can download a three-sheet Excel workbook containing individual applications and employee and department summaries. The export defaults to Approved. Choose All or a specific status to change the reporting scope. The record count covers every matching application before pagination. The workbook retains both original dates; period totals apply the configured calendar and cap overlapping approved days. HR administrators can export the organization, managers their own and direct reports’ applications, and other demo roles their own records. New requests and review decisions save application and approval metadata. Older stored applications retain blank cells for metadata that was never recorded.

## Configurable views and forms

Employees → Directory starts with Employee Name, Employee ID, Department, Designation and Status. Edit Columns adds permitted directory fields, sets widths and changes their order. Drag the edge of a column header to resize it. Edit Filters supports typed conditions with AND or OR. View Configuration saves the current sorting, page size, filters and column settings, manages personal views, and sets the default for the current demo user. The Excel menu downloads the current columns in order for the filtered list or its selected records, across pages.

HR and Super Admin users can configure existing fields from the employee editor and customer and project record forms. Settings include section and field order, visibility, width and read-only behavior. Preview and Restore Default Layout are available in the configuration panel. Required fields stay available. Layout settings are shared within the browser workspace.

## Customers, projects and time entry

Customer Management contains Accounts, Contacts, Leads, Opportunities, Activities, Cases, Quotes, Contracts and Campaigns. Use a record timeline to log a note, call, meeting, email activity, task, appointment, follow-up or a downloadable fictional sample attachment. The Activities list reads the same records and displays their parent. Dates and author information are recorded locally. Accounts list related customer and project records.

Project Operations → Project Management combines project and task lists. Open a project to manage tasks, team assignments, milestones and sample documents. The Tasks tab offers a grid and a status-grouped Kanban view. Project completion is the rounded mean progress of non-cancelled tasks. Completed tasks count as 100 percent. A project without eligible tasks shows zero. Actual hours sum approved timesheets linked to each project or task.

Daily entries support client, project, project-filtered task, billing and work description. Timesheets → Weekly timesheet edits daily drafts and submits entries through the existing approval workflow. The original Entries and Weekly calendar tabs are also available. A saved draft can be reopened in either entry screen. The project Timesheets tab shows related entries.

The additive migration keeps historical timesheet labels and attaches stable project and task IDs. Existing names without a project master become project records. Customer owners, project managers, assignees and team members reference the existing employee master. New workspace collections also store related activities, milestones, project document descriptions and shared form layouts. Personal views use separate browser storage keys for each demo identity and grid.

## Data and assumptions

Changes are stored in localStorage for the current browser and origin. The profile menu includes **Reset demo data** for HR and Super Admin roles. Use fictional data and sample receipt images. Role switching is a UI demonstration, with no backend or authentication. The assistant uses predefined local responses.

Salary values are in INR. Payroll uses illustrative rates applied to monthly basic salary: HRA 40%, allowances 10%, PF 12%, ESI 0.75% of gross when gross is at most ₹21,000, and tax 5% of gross. Settlement uses one simulated month of net pay. Approved payslips retain their original salary snapshot.

The shared visual theme uses orange accents, a neutral sidebar, and white content panels. Its color tokens are defined in `src/style.css` and exposed through the Tailwind configuration.
