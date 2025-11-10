/**
 * 老師資料
 */
export interface Teacher {
  name: string;
  categories: string[];  // 科目類別:英文、數學、科學等
}

/**
 * 考試期設定
 */
export interface ExamPeriod {
  numDays: number;           // 考試天數
  classesPerDay: number[];   // 每日班數 [22, 22, 22, 22, 8]
  shiftsPerClass: number;    // 每班更數(通常=2)
}

/**
 * 排班結果
 */
export interface Assignment {
  teacher: string;
  day: number;      // 0-based
  classId: number;  // 0-based
  shift: number;    // 0=早更, 1=午更
}

/**
 * 約束條件
 */
export interface Constraint {
  id: string;
  name: string;
  enabled: boolean;
  weight: number;   // 預留:軟約束權重 (0-100)
  type: 'hard' | 'soft';
}

/**
 * 老師約束設定
 */
export interface TeacherConstraints {
  // 預設值 (其他未指定老師)
  defaultMin: number;
  defaultMax: number;
  
  // 特定老師名單
  minShifts: {
    teachers: string[];
    count: number;  // 最少幾更
  };
  maxShifts: {
    teachers: string[];
    count: number;  // 最多幾更
  };
  noShifts: string[];        // 不能有班
  
  // 特定日子限制 (day: 0-based)
  dayRestrictions: {
    [day: number]: string[];  // 該日不能有班的老師
  };
}

/**
 * 驗證結果
 */
export interface ValidationResult {
  type: 'success' | 'warning' | 'error';
  icon: string;
  message: string;
  detail?: string;
}

/**
 * 約束選項
 */
export interface ConstraintOptions {
  maxShiftsPerDay: number;  // 老師每日最多更數
  consecutiveMode: 'strict' | 'flexible';  // 同班連續更數模式
}

/**
 * 求解結果
 */
export interface SolveResult {
  status: 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE';
  assignments: Assignment[];
  score?: string;
  violations?: string[];  // 違反的軟約束
}
