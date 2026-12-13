export const APPROVAL_MODULES = [
  "Quotations",
  "Purchase",
  "Expenses",
  "Payments",
  "Solar Projects",
] as const;

export type ApprovalModule = (typeof APPROVAL_MODULES)[number];
export type ApprovalStatus = "Pending" | "Approved" | "Rejected";
export type RuleStatus = "Active" | "Inactive";

export type ApprovalRule = {
  id: string;
  name: string;
  module: ApprovalModule;
  approverRole: string;
  minAmount: number | null;
  maxAmount: number | null;
  level: string;
  requireRemarks: boolean;
  status: RuleStatus;
  description: string;
  lastUpdated: string;
};

export type ApprovalRequest = {
  id: string;
  activity: string;
  module: ApprovalModule;
  requestedBy: string;
  requesterRole: string;
  amount: number | null;
  description: string;
  approver: string;
  approverRole: string;
  submittedAt: string;
  decisionAt: string | null;
  status: ApprovalStatus;
  remarks: string;
};

export const DEMO_APPROVER_ROLES = [
  "Admin",
  "Purchase Manager",
  "Finance Manager",
  "Project Manager",
];

export const INITIAL_APPROVAL_RULES: ApprovalRule[] = [
  {
    id: "rule-quotation-discount",
    name: "Quotation Discount Approval",
    module: "Quotations",
    approverRole: "Admin",
    minAmount: 10000,
    maxAmount: null,
    level: "Level 1",
    requireRemarks: true,
    status: "Active",
    description: "Review discounts above the standard sales threshold before a quotation is shared.",
    lastUpdated: "2026-11-28",
  },
  {
    id: "rule-purchase-order",
    name: "Purchase Order Approval",
    module: "Purchase",
    approverRole: "Purchase Manager",
    minAmount: 25000,
    maxAmount: null,
    level: "Level 2",
    requireRemarks: true,
    status: "Active",
    description: "Authorize purchase orders before they are issued to a supplier.",
    lastUpdated: "2026-11-26",
  },
  {
    id: "rule-expense-request",
    name: "Expense Request Approval",
    module: "Expenses",
    approverRole: "Admin",
    minAmount: 5000,
    maxAmount: 50000,
    level: "Level 1",
    requireRemarks: false,
    status: "Active",
    description: "Review employee expense requests within the configured amount range.",
    lastUpdated: "2026-11-20",
  },
  {
    id: "rule-payment",
    name: "Payment Approval",
    module: "Payments",
    approverRole: "Finance Manager",
    minAmount: 30000,
    maxAmount: null,
    level: "Level 2",
    requireRemarks: true,
    status: "Inactive",
    description: "Require finance review for outgoing payments above the threshold.",
    lastUpdated: "2026-11-14",
  },
  {
    id: "rule-installation-completion",
    name: "Installation Completion Approval",
    module: "Solar Projects",
    approverRole: "Project Manager",
    minAmount: null,
    maxAmount: null,
    level: "Level 1",
    requireRemarks: true,
    status: "Active",
    description: "Confirm the installation checklist and handover details before project completion.",
    lastUpdated: "2026-11-10",
  },
];

export const INITIAL_APPROVAL_REQUESTS: ApprovalRequest[] = [
  {
    id: "APR-2026-0048",
    activity: "Purchase Request",
    module: "Purchase",
    requestedBy: "Amit Verma",
    requesterRole: "Purchase Executive",
    amount: 50000,
    description: "Procurement of solar mounting structures and DC cables for the Green Valley site.",
    approver: "Ravi Mehta",
    approverRole: "Purchase Manager",
    submittedAt: "2026-12-05",
    decisionAt: null,
    status: "Pending",
    remarks: "Awaiting review.",
  },
  {
    id: "APR-2026-0047",
    activity: "Expense Request",
    module: "Expenses",
    requestedBy: "Neha Sharma",
    requesterRole: "Operations Executive",
    amount: 5000,
    description: "Local site inspection travel and parking expenses for the week.",
    approver: "Kavita Rao",
    approverRole: "Admin",
    submittedAt: "2026-12-04",
    decisionAt: "2026-12-05",
    status: "Approved",
    remarks: "Receipts reviewed; approved within the monthly travel allowance.",
  },
  {
    id: "APR-2026-0046",
    activity: "Quotation Discount",
    module: "Quotations",
    requestedBy: "Sanjay Patel",
    requesterRole: "Sales Executive",
    amount: 10000,
    description: "Additional discount requested for the 8 kW residential rooftop proposal.",
    approver: "Kavita Rao",
    approverRole: "Admin",
    submittedAt: "2026-12-03",
    decisionAt: "2026-12-04",
    status: "Rejected",
    remarks: "The revised discount is outside the approved margin. Please submit an updated quotation.",
  },
  {
    id: "APR-2026-0045",
    activity: "Payment Request",
    module: "Payments",
    requestedBy: "Priya Nair",
    requesterRole: "Finance Executive",
    amount: 30000,
    description: "Scheduled milestone payment for the inverter and balance-of-system supplier.",
    approver: "Anil Desai",
    approverRole: "Finance Manager",
    submittedAt: "2026-12-02",
    decisionAt: null,
    status: "Pending",
    remarks: "Awaiting finance review.",
  },
  {
    id: "APR-2026-0044",
    activity: "Installation Completion",
    module: "Solar Projects",
    requestedBy: "Rahul Singh",
    requesterRole: "Installation Engineer",
    amount: null,
    description: "Final site checklist and customer handover submitted for the Sunrise Residency project.",
    approver: "Manoj Kulkarni",
    approverRole: "Project Manager",
    submittedAt: "2026-12-01",
    decisionAt: "2026-12-02",
    status: "Approved",
    remarks: "Checklist reviewed and handover documents confirmed.",
  },
  {
    id: "APR-2026-0043",
    activity: "Purchase Request",
    module: "Purchase",
    requestedBy: "Deepak Yadav",
    requesterRole: "Purchase Executive",
    amount: 78000,
    description: "Additional PV modules requested after the site capacity was revised.",
    approver: "Ravi Mehta",
    approverRole: "Purchase Manager",
    submittedAt: "2026-11-30",
    decisionAt: "2026-12-01",
    status: "Rejected",
    remarks: "Please attach the revised bill of materials before resubmitting.",
  },
  {
    id: "APR-2026-0042",
    activity: "Expense Request",
    module: "Expenses",
    requestedBy: "Meera Joshi",
    requesterRole: "Project Coordinator",
    amount: 2500,
    description: "Courier and document handling charges for net-metering submissions.",
    approver: "Kavita Rao",
    approverRole: "Admin",
    submittedAt: "2026-11-29",
    decisionAt: "2026-11-30",
    status: "Approved",
    remarks: "Supporting receipt reviewed.",
  },
  {
    id: "APR-2026-0041",
    activity: "Quotation Discount",
    module: "Quotations",
    requestedBy: "Nikhil Shah",
    requesterRole: "Sales Executive",
    amount: 7500,
    description: "Requested discount for a commercial rooftop project proposal.",
    approver: "Kavita Rao",
    approverRole: "Admin",
    submittedAt: "2026-11-28",
    decisionAt: "2026-11-29",
    status: "Approved",
    remarks: "Approved within the margin threshold.",
  },
  {
    id: "APR-2026-0040",
    activity: "Payment Request",
    module: "Payments",
    requestedBy: "Sonal Gupta",
    requesterRole: "Finance Executive",
    amount: 18000,
    description: "Advance payment request for electrical safety equipment.",
    approver: "Anil Desai",
    approverRole: "Finance Manager",
    submittedAt: "2026-11-27",
    decisionAt: null,
    status: "Pending",
    remarks: "Awaiting finance review.",
  },
  {
    id: "APR-2026-0039",
    activity: "Installation Completion",
    module: "Solar Projects",
    requestedBy: "Karan Joshi",
    requesterRole: "Installation Engineer",
    amount: null,
    description: "Commissioning checklist submitted for the Lakeview Homes rooftop system.",
    approver: "Manoj Kulkarni",
    approverRole: "Project Manager",
    submittedAt: "2026-11-26",
    decisionAt: "2026-11-28",
    status: "Rejected",
    remarks: "Attach the inverter commissioning report and submit again.",
  },
  {
    id: "APR-2026-0038",
    activity: "Purchase Request",
    module: "Purchase",
    requestedBy: "Amit Verma",
    requesterRole: "Purchase Executive",
    amount: 120000,
    description: "Purchase request for project-specific DC isolators and protection equipment.",
    approver: "Ravi Mehta",
    approverRole: "Purchase Manager",
    submittedAt: "2026-11-25",
    decisionAt: null,
    status: "Pending",
    remarks: "Awaiting supplier quotation review.",
  },
  {
    id: "APR-2026-0037",
    activity: "Expense Request",
    module: "Expenses",
    requestedBy: "Neha Sharma",
    requesterRole: "Operations Executive",
    amount: 8400,
    description: "Site accommodation and local transport for the installation crew.",
    approver: "Kavita Rao",
    approverRole: "Admin",
    submittedAt: "2026-11-24",
    decisionAt: "2026-11-25",
    status: "Approved",
    remarks: "Approved against the project travel allowance.",
  },
];
