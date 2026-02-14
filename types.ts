
export enum UserRole {
  ADMIN = 'ADMIN',
  CARETAKER = 'CARETAKER',
  DOCTOR = 'DOCTOR',
  TEACHER = 'TEACHER',
  DONOR = 'DONOR'
}

export enum AttendanceStatus {
  PRESENT = 'Present',
  ABSENT = 'Absent',
  LATE = 'Late'
}

export enum SponsorshipPeriod {
  ONE_TIME = 'One-time',
  MONTHLY = 'Monthly',
  QUARTERLY = 'Quarterly',
  ANNUALLY = 'Annually'
}

export interface AttendanceRecord {
  id: string;
  childId: string;
  childName: string;
  date: string;
  status: AttendanceStatus;
  notes?: string;
}

export interface Staff {
  id: string;
  name: string;
  role: UserRole.DOCTOR | UserRole.TEACHER | UserRole.ADMIN | UserRole.CARETAKER;
  specialization: string;
  contact: string;
  joinedDate: string;
  dob: string;
  medicalCondition?: string;
  photo: string;
  healthStatus?: 'Normal' | 'At Risk' | 'Critical';
}

export interface StaffRequest {
  id: string;
  staffId: string;
  staffName: string;
  type: 'Resource' | 'Maintenance' | 'Medical' | 'Personal' | 'Other';
  subject: string;
  description: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  date: string;
}

export interface MedicalRecord {
  id: string;
  personId: string;
  personName: string;
  personType: 'Child' | 'Staff';
  diagnosis: string;
  treatment: string;
  prescriptions: string[]; 
  date: string;
  nextCheckup?: string;
  severity: 'Low' | 'Medium' | 'High' | 'Emergency';
  cost: number;
}

export interface Child {
  id: string;
  name: string;
  age: number;
  dob: string;
  medicalCondition?: string;
  gender: 'Male' | 'Female' | 'Other';
  photo: string;
  health: {
    height: number;
    weight: number;
    temp: number;
    symptoms: string[];
    bmi: number;
    status: 'Normal' | 'At Risk' | 'Critical';
  };
  education: {
    level: string;
    marks: number;
    attendance: number;
    interests: string[];
    recommendation: string;
  };
  behavior: {
    notes: string;
    sentiment: 'Normal' | 'Stress' | 'Aggression';
    score: number;
  };
  isSponsored?: boolean;
}

export interface Resource {
  id: string;
  name: string;
  category: 'Food' | 'Medicine' | 'Clothes' | 'Books' | 'Utilities';
  stock: number;
  unit: string;
  usageRate: number;
  threshold: number;
  // Optional daily usage history for forecasting models.
  // Each entry represents units consumed on that date.
  usageHistory?: ResourceUsageSample[];
  prediction: {
    daysRemaining: number;
    nextRequirement: number;
    costEstimate: number;
    // Optional forecasting metadata (explainable + auditable).
    method?: 'usage_rate' | 'linear_regression';
    historyDays?: number;
    dailyUsageForecast?: number;
    trendPerDay?: number;
    r2?: number;
  };
}

export interface ResourceUsageSample {
  date: string; // YYYY-MM-DD
  used: number;
}

export type DonationCategory = 'Medical Relief' | 'Nutritional Support' | 'Educational Kits' | 'Infrastructure' | 'General Care' | 'Child Sponsorship';

export interface Donation {
  id: string;
  donorName: string;
  amount: number;
  date: string;
  type: DonationCategory;
  message?: string;
  isFlagged: boolean;
  reason?: string;
  sponsorshipPeriod?: SponsorshipPeriod;
  targetChildIds?: string[];
}

export interface FundStats {
  totalFunds: number;
  monthlyExpenses: number;
  predictedRequirement: number;
  shortfall: number;
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ChildRisk {
  childId: string;
  riskLevel: RiskLevel;
  riskScore: number; // 0..1 (higher = higher risk)
  mainFactors: string[];
  recommendedActions: string[];
  lastUpdated: string; // ISO timestamp
  model?: {
    type?: string;
    version?: string;
    trainedAt?: string;
    labelSource?: string;
  };
}

export interface ChildRiskView extends ChildRisk {
  childName?: string;
  age?: number;
  gender?: string;
  healthStatus?: string;
  behaviorSentiment?: string;
}

export interface RiskAlert {
  id: string;
  type: 'CHILD_RISK_HIGH';
  childId: string;
  childName: string;
  previousRiskLevel?: RiskLevel | null;
  newRiskLevel: RiskLevel;
  mainFactors: string[];
  createdAt: string; // ISO timestamp
  acknowledged: boolean;
}

export interface RiskMeta {
  lastRun: string;
  runId: string;
  reason: string;
  modelVersion?: string;
  labelSource?: string;
  trainedAt?: string;
  modelPath?: string;
  featureImportance?: Array<{ feature: string; importance: number }>;
}
