/**
 * 貪心算法排更求解器 (Greedy Duty Scheduler Solver)
 *
 * 策略:
 * 1. 優先滿足「最少更數」老師
 * 2. 平衡其他老師的工作量
 * 3. 嚴格遵守所有約束條件
 *
 * 適用場景: 中小型排更問題 (< 200 更)
 */
// ============ 核心求解器 ============
export class GreedyDutySchedulerSolver {
    constructor(config) {
        this.assignments = [];
        this.teacherShifts = new Map();
        this.teacherDayShifts = new Map(); // teacher -> day -> count
        this.teacherClassShifts = new Map(); // teacher -> "day-class" -> [shift indices]
        this.config = config;
        this.initializeTeacherMaps();
    }
    // 初始化老師統計
    initializeTeacherMaps() {
        const availableTeachers = this.config.teachers.filter(t => !this.config.constraints.noShifts.includes(t));
        availableTeachers.forEach(teacher => {
            this.teacherShifts.set(teacher, 0);
            this.teacherDayShifts.set(teacher, new Map());
            this.teacherClassShifts.set(teacher, new Map());
        });
    }
    // 主求解函數
    solve() {
        const startTime = performance.now();
        try {
            console.log('🚀 開始排更...');
            console.log(`📊 總更數: ${this.getTotalShifts()}, 可用老師: ${this.teacherShifts.size}`);
            // Phase 1: 貪心分配
            this.greedyAssign();
            // Phase 2: 驗證結果
            const validation = this.validateAssignments();
            if (!validation.valid) {
                throw new Error('驗證失敗:\n' + validation.errors.join('\n'));
            }
            // Phase 3: 生成驗證報告
            const validationReport = this.generateValidationReport();
            const solveTime = performance.now() - startTime;
            console.log(`✅ 排更成功! 耗時: ${solveTime.toFixed(2)}ms`);
            return {
                success: true,
                assignments: this.assignments,
                statistics: this.generateStatistics(),
                message: `成功分配 ${this.assignments.length} 個更次給 ${this.teacherShifts.size} 位老師`,
                solveTime,
                validationReport
            };
        }
        catch (error) {
            const solveTime = performance.now() - startTime;
            console.error('❌ 排更失敗:', error);
            return {
                success: false,
                assignments: [],
                statistics: this.generateStatistics(),
                message: error instanceof Error ? error.message : '未知錯誤',
                solveTime,
                validationReport: this.generateValidationReport()
            };
        }
    }
    // 計算總更數
    getTotalShifts() {
        return this.config.classesPerDay.reduce((sum, c) => sum + c, 0) * this.config.shiftsPerClass;
    }
    // ============ Phase 1: 貪心分配 ============
    greedyAssign() {
        // 遍歷每一天,每一班,每一更
        for (let day = 0; day < this.config.numDays; day++) {
            const classCount = this.config.classesPerDay[day];
            for (let classNum = 0; classNum < classCount; classNum++) {
                for (let shift = 0; shift < this.config.shiftsPerClass; shift++) {
                    const teacher = this.selectTeacher(day, classNum, shift);
                    if (!teacher) {
                        const available = this.getAvailableTeachers(day, classNum, shift);
                        throw new Error(`❌ 無法為 Day ${day + 1}, Class ${classNum + 1}, Shift ${shift + 1} 找到合適老師\n` +
                            `📋 當前可用老師: ${available.length === 0 ? '無' : available.join(', ')}\n` +
                            `💡 建議: 檢查約束設定是否過嚴,或增加可用老師數量`);
                    }
                    this.assignTeacher(day, classNum, shift, teacher);
                }
            }
            console.log(`✓ Day ${day + 1} 完成`);
        }
    }
    // 選擇最佳老師
    selectTeacher(day, classNum, shift) {
        // 1. 取得可用候選老師
        const candidates = this.getAvailableTeachers(day, classNum, shift);
        if (candidates.length === 0) {
            return null;
        }
        // 2. 依優先級排序
        const sorted = candidates.sort((a, b) => {
            // 優先級 1: 有「最少更數」約束且未達標
            const aIsMinShift = this.config.constraints.minShifts.teachers.includes(a);
            const bIsMinShift = this.config.constraints.minShifts.teachers.includes(b);
            const aCurrentShifts = this.teacherShifts.get(a) || 0;
            const bCurrentShifts = this.teacherShifts.get(b) || 0;
            const minCount = this.config.constraints.minShifts.count;
            if (aIsMinShift && aCurrentShifts < minCount && (!bIsMinShift || bCurrentShifts >= minCount)) {
                return -1;
            }
            if (bIsMinShift && bCurrentShifts < minCount && (!aIsMinShift || aCurrentShifts >= minCount)) {
                return 1;
            }
            // 優先級 2: 當前更數最少的老師 (平衡分配)
            if (aCurrentShifts !== bCurrentShifts) {
                return aCurrentShifts - bCurrentShifts;
            }
            // 優先級 3: 今日更數最少的老師
            const aTodayShifts = this.teacherDayShifts.get(a)?.get(day) || 0;
            const bTodayShifts = this.teacherDayShifts.get(b)?.get(day) || 0;
            return aTodayShifts - bTodayShifts;
        });
        return sorted[0];
    }
    // 取得可用老師
    getAvailableTeachers(day, classNum, shift) {
        const allTeachers = Array.from(this.teacherShifts.keys());
        return allTeachers.filter(teacher => {
            // 檢查 1: 不在日期限制名單
            const dayRestricted = this.config.constraints.dayRestrictions[day] || [];
            if (dayRestricted.includes(teacher)) {
                return false;
            }
            // 檢查 2: 未超過每日最多更數
            const todayShifts = this.teacherDayShifts.get(teacher)?.get(day) || 0;
            if (todayShifts >= this.config.options.maxShiftsPerDay) {
                return false;
            }
            // 檢查 3: 未超過個人總更數上限
            const currentShifts = this.teacherShifts.get(teacher) || 0;
            const maxShifts = this.getMaxShiftsForTeacher(teacher);
            if (currentShifts >= maxShifts) {
                return false;
            }
            // 檢查 4: 同班連續更數約束
            if (!this.canAssignToClass(teacher, day, classNum, shift)) {
                return false;
            }
            return true;
        });
    }
    // 檢查同班連續更數約束
    canAssignToClass(teacher, day, classNum, shift) {
        const classKey = `${day}-${classNum}`;
        const classShifts = this.teacherClassShifts.get(teacher)?.get(classKey) || [];
        if (classShifts.length === 0) {
            return true; // 首次分配到這班,可以
        }
        // 已在這班有更次
        const todayShifts = this.teacherDayShifts.get(teacher)?.get(day) || 0;
        // 如果已達每日上限,不能再分配
        if (todayShifts >= this.config.options.maxShiftsPerDay) {
            return false;
        }
        // 嚴格模式: 必須連續
        if (this.config.options.consecutiveMode === 'strict') {
            const lastShift = Math.max(...classShifts);
            return shift === lastShift + 1;
        }
        // 彈性模式: 同一班同一天可以有多更,但不需要連續
        return true;
    }
    // 分配老師到更次
    assignTeacher(day, classNum, shift, teacher) {
        // 記錄分配
        this.assignments.push({ day, classNum, shift, teacher });
        // 更新總更數
        this.teacherShifts.set(teacher, (this.teacherShifts.get(teacher) || 0) + 1);
        // 更新每日更數
        const dayMap = this.teacherDayShifts.get(teacher) || new Map();
        dayMap.set(day, (dayMap.get(day) || 0) + 1);
        this.teacherDayShifts.set(teacher, dayMap);
        // 更新同班更數
        const classKey = `${day}-${classNum}`;
        const classMap = this.teacherClassShifts.get(teacher) || new Map();
        const shifts = classMap.get(classKey) || [];
        shifts.push(shift);
        classMap.set(classKey, shifts);
        this.teacherClassShifts.set(teacher, classMap);
    }
    // 取得老師的更數上限
    getMaxShiftsForTeacher(teacher) {
        // 有特定「最多更數」約束
        if (this.config.constraints.maxShifts.teachers.includes(teacher)) {
            return this.config.constraints.maxShifts.count;
        }
        // 使用預設上限
        return this.config.constraints.defaultMax;
    }
    // ============ Phase 2: 驗證 ============
    validateAssignments() {
        const errors = [];
        // 檢查總更數
        const totalExpected = this.getTotalShifts();
        if (this.assignments.length !== totalExpected) {
            errors.push(`❌ 總更數不符: 預期 ${totalExpected},實際 ${this.assignments.length}`);
        }
        // 檢查「最少更數」約束
        this.config.constraints.minShifts.teachers.forEach(teacher => {
            const actualShifts = this.teacherShifts.get(teacher) || 0;
            if (actualShifts < this.config.constraints.minShifts.count) {
                errors.push(`❌ ${teacher} 未達最少更數: 需要 ${this.config.constraints.minShifts.count},實際 ${actualShifts}`);
            }
        });
        // 檢查「最多更數」約束
        this.config.constraints.maxShifts.teachers.forEach(teacher => {
            const actualShifts = this.teacherShifts.get(teacher) || 0;
            if (actualShifts > this.config.constraints.maxShifts.count) {
                errors.push(`❌ ${teacher} 超過最多更數: 上限 ${this.config.constraints.maxShifts.count},實際 ${actualShifts}`);
            }
        });
        // 檢查「每日最多更數」
        this.teacherDayShifts.forEach((dayMap, teacher) => {
            dayMap.forEach((count, day) => {
                if (count > this.config.options.maxShiftsPerDay) {
                    errors.push(`❌ ${teacher} 在 Day ${day + 1} 超過每日上限: 上限 ${this.config.options.maxShiftsPerDay},實際 ${count}`);
                }
            });
        });
        // 檢查日期限制
        this.assignments.forEach(a => {
            const restricted = this.config.constraints.dayRestrictions[a.day] || [];
            if (restricted.includes(a.teacher)) {
                errors.push(`❌ ${a.teacher} 在 Day ${a.day + 1} 有限制,但被分配了班`);
            }
        });
        return {
            valid: errors.length === 0,
            errors
        };
    }
    // ============ 統計與輸出 ============
    generateStatistics() {
        const dayShifts = new Map();
        for (let day = 0; day < this.config.numDays; day++) {
            const count = this.assignments.filter(a => a.day === day).length;
            dayShifts.set(day, count);
        }
        return {
            teacherShifts: new Map(this.teacherShifts),
            dayShifts,
            unmetConstraints: []
        };
    }
    // 生成詳細驗證報告
    generateValidationReport() {
        const minShiftsCheck = [];
        const maxShiftsCheck = [];
        const dayRestrictionsCheck = [];
        const maxShiftsPerDayCheck = [];
        // 檢查「最少更數」
        this.config.constraints.minShifts.teachers.forEach(teacher => {
            const actual = this.teacherShifts.get(teacher) || 0;
            const required = this.config.constraints.minShifts.count;
            minShiftsCheck.push({
                teacher,
                required,
                actual,
                pass: actual >= required
            });
        });
        // 檢查「最多更數」
        this.config.constraints.maxShifts.teachers.forEach(teacher => {
            const actual = this.teacherShifts.get(teacher) || 0;
            const limit = this.config.constraints.maxShifts.count;
            maxShiftsCheck.push({
                teacher,
                limit,
                actual,
                pass: actual <= limit
            });
        });
        // 檢查「日期限制」
        Object.entries(this.config.constraints.dayRestrictions).forEach(([dayStr, teachers]) => {
            const day = parseInt(dayStr);
            teachers.forEach(teacher => {
                const hasAssignment = this.assignments.some(a => a.day === day && a.teacher === teacher);
                if (hasAssignment) {
                    dayRestrictionsCheck.push({
                        teacher,
                        day,
                        violated: true
                    });
                }
            });
        });
        // 檢查「每日最多更數」
        this.teacherDayShifts.forEach((dayMap, teacher) => {
            dayMap.forEach((actual, day) => {
                const limit = this.config.options.maxShiftsPerDay;
                maxShiftsPerDayCheck.push({
                    teacher,
                    day,
                    limit,
                    actual,
                    pass: actual <= limit
                });
            });
        });
        // 計算更數分佈
        const shiftDistribution = new Map();
        this.teacherShifts.forEach(count => {
            shiftDistribution.set(count, (shiftDistribution.get(count) || 0) + 1);
        });
        // 計算統計摘要
        const allShiftCounts = Array.from(this.teacherShifts.values());
        const totalTeachers = allShiftCounts.length;
        const totalShifts = allShiftCounts.reduce((sum, c) => sum + c, 0);
        const averageShifts = totalTeachers > 0 ? totalShifts / totalTeachers : 0;
        const minShifts = totalTeachers > 0 ? Math.min(...allShiftCounts) : 0;
        const maxShifts = totalTeachers > 0 ? Math.max(...allShiftCounts) : 0;
        const allConstraintsMet = minShiftsCheck.every(c => c.pass) &&
            maxShiftsCheck.every(c => c.pass) &&
            dayRestrictionsCheck.length === 0 &&
            maxShiftsPerDayCheck.every(c => c.pass);
        return {
            totalShifts,
            constraintChecks: {
                minShiftsCheck,
                maxShiftsCheck,
                dayRestrictionsCheck,
                maxShiftsPerDayCheck: maxShiftsPerDayCheck.filter(c => !c.pass)
            },
            shiftDistribution,
            summary: {
                allConstraintsMet,
                totalTeachers,
                averageShiftsPerTeacher: averageShifts,
                minShiftsAssigned: minShifts,
                maxShiftsAssigned: maxShifts
            }
        };
    }
    // 生成人類可讀的結果
    formatResult() {
        let output = '=== 📋 排更結果 ===\n\n';
        // 按日期分組
        for (let day = 0; day < this.config.numDays; day++) {
            output += `📅 Day ${day + 1}\n`;
            const dayAssignments = this.assignments.filter(a => a.day === day);
            const classesByNum = new Map();
            dayAssignments.forEach(a => {
                if (!classesByNum.has(a.classNum)) {
                    classesByNum.set(a.classNum, []);
                }
                classesByNum.get(a.classNum).push(a);
            });
            // 按班別排序
            const sortedClasses = Array.from(classesByNum.entries()).sort((a, b) => a[0] - b[0]);
            sortedClasses.forEach(([classNum, assignments]) => {
                output += `  📚 Class ${classNum + 1}: `;
                const sortedAssignments = assignments.sort((a, b) => a.shift - b.shift);
                const teachersList = sortedAssignments.map(a => a.teacher).join(', ');
                output += `${teachersList}\n`;
            });
            output += '\n';
        }
        // 老師統計
        output += '=== 👥 老師工作統計 ===\n\n';
        const sortedTeachers = Array.from(this.teacherShifts.entries())
            .sort((a, b) => b[1] - a[1]);
        sortedTeachers.forEach(([teacher, count]) => {
            const days = [];
            this.teacherDayShifts.get(teacher)?.forEach((c, d) => {
                if (c > 0)
                    days.push(`Day ${d + 1}(${c})`);
            });
            output += `${teacher}: ${count} 更 [${days.join(', ')}]\n`;
        });
        return output;
    }
    // 生成 CSV 格式結果 (供下載) - 修復 Excel 亂碼問題
    generateCSV() {
        // 加上 BOM (Byte Order Mark) 讓 Excel 正確識別 UTF-8
        let csv = '\uFEFF';
        csv += 'Day,Class,開考時間1,收卷時間1,開考時間2,收卷時間2,學科1,學科2,考試班級1,考試班級2,Shift 1 Teacher,Shift 2 Teacher,監考時間1,監考時間2\n';
        // 按 Day 和 Class 分組,每個 Class 一行
        const groupedByDayClass = new Map();
        this.assignments.forEach(a => {
            const key = `${a.day}-${a.classNum}`;
            if (!groupedByDayClass.has(key)) {
                groupedByDayClass.set(key, []);
            }
            groupedByDayClass.get(key).push(a);
        });
        // 排序並輸出
        const sortedKeys = Array.from(groupedByDayClass.keys()).sort((a, b) => {
            const [dayA, classA] = a.split('-').map(Number);
            const [dayB, classB] = b.split('-').map(Number);
            if (dayA !== dayB)
                return dayA - dayB;
            return classA - classB;
        });
        sortedKeys.forEach(key => {
            const assignments = groupedByDayClass.get(key);
            const [day, classNum] = key.split('-').map(Number);
            // 排序 shifts
            assignments.sort((a, b) => a.shift - b.shift);
            // 輸出一行
            csv += `${day + 1},${classNum + 1},`; // Day, Class
            csv += ',,,,,,,,'; // 8 個空欄位 (開考時間1, 收卷時間1, 開考時間2, 收卷時間2, 學科1, 學科2, 考試班級1, 考試班級2)
            // Shift 1 Teacher
            csv += assignments.length > 0 ? assignments[0].teacher : '';
            csv += ',';
            // Shift 2 Teacher
            csv += assignments.length > 1 ? assignments[1].teacher : '';
            csv += ',';
            // 監考時間1, 監考時間2 (空欄位)
            csv += ',';
            csv += '\n';
        });
        return csv;
    }
    // 生成驗證報告文字
    generateValidationReportText() {
        const report = this.generateValidationReport();
        let output = '=== 📊 驗證報告 ===\n\n';
        // 1. 總體資訊
        output += `⏱️  求解時間: ${this.solveTime?.toFixed(2) || 0}ms\n`;
        output += `📋 總更數: ${report.totalShifts}\n`;
        output += `👥 參與老師: ${report.summary.totalTeachers} 位\n`;
        output += `📊 平均更數: ${report.summary.averageShiftsPerTeacher.toFixed(2)} 更/人\n`;
        output += `📉 最少更數: ${report.summary.minShiftsAssigned} 更\n`;
        output += `📈 最多更數: ${report.summary.maxShiftsAssigned} 更\n\n`;
        // 2. 更數分佈
        output += '=== 📊 更數分佈 ===\n\n';
        const sortedDist = Array.from(report.shiftDistribution.entries()).sort((a, b) => a[0] - b[0]);
        sortedDist.forEach(([shifts, count]) => {
            const bar = '█'.repeat(Math.min(count, 50));
            output += `${shifts} 更: ${count} 位老師 ${bar}\n`;
        });
        output += '\n';
        // 3. 約束檢查結果
        output += '=== ✅ 約束檢查 ===\n\n';
        // 3.1 最少更數
        if (report.constraintChecks.minShiftsCheck.length > 0) {
            output += '📌 最少更數約束:\n';
            report.constraintChecks.minShiftsCheck.forEach(c => {
                const icon = c.pass ? '✅' : '❌';
                output += `  ${icon} ${c.teacher}: 需要 ≥${c.required} 更, 實際 ${c.actual} 更\n`;
            });
            output += '\n';
        }
        // 3.2 最多更數
        if (report.constraintChecks.maxShiftsCheck.length > 0) {
            output += '📌 最多更數約束:\n';
            report.constraintChecks.maxShiftsCheck.forEach(c => {
                const icon = c.pass ? '✅' : '❌';
                output += `  ${icon} ${c.teacher}: 上限 ≤${c.limit} 更, 實際 ${c.actual} 更\n`;
            });
            output += '\n';
        }
        // 3.3 日期限制
        if (report.constraintChecks.dayRestrictionsCheck.length > 0) {
            output += '📌 日期限制違反:\n';
            report.constraintChecks.dayRestrictionsCheck.forEach(c => {
                output += `  ❌ ${c.teacher}: Day ${c.day + 1} 不應有班但被分配了\n`;
            });
            output += '\n';
        }
        else {
            output += '📌 日期限制: ✅ 全部符合\n\n';
        }
        // 3.4 每日最多更數
        if (report.constraintChecks.maxShiftsPerDayCheck.length > 0) {
            output += '📌 每日最多更數違反:\n';
            report.constraintChecks.maxShiftsPerDayCheck.forEach(c => {
                output += `  ❌ ${c.teacher} Day ${c.day + 1}: 上限 ${c.limit} 更, 實際 ${c.actual} 更\n`;
            });
            output += '\n';
        }
        else {
            output += '📌 每日最多更數: ✅ 全部符合\n\n';
        }
        // 4. 合理性評估
        output += '=== 🔍 合理性評估 ===\n\n';
        const avgShifts = report.summary.averageShiftsPerTeacher;
        const minShifts = report.summary.minShiftsAssigned;
        const maxShifts = report.summary.maxShiftsAssigned;
        const variance = maxShifts - minShifts;
        if (report.summary.allConstraintsMet) {
            output += '✅ 所有約束條件都已滿足\n';
        }
        else {
            output += '⚠️  有部分約束未能滿足,請檢查上方報告\n';
        }
        if (variance <= 1) {
            output += '✅ 工作量分配非常均衡 (差距 ≤1 更)\n';
        }
        else if (variance <= 2) {
            output += '✅ 工作量分配均衡 (差距 ≤2 更)\n';
        }
        else if (variance <= 3) {
            output += '⚠️  工作量分配尚可 (差距 ≤3 更)\n';
        }
        else {
            output += `⚠️  工作量分配不均 (最大差距 ${variance} 更),建議調整約束\n`;
        }
        // 檢查是否有老師工作量過高/過低
        const overworked = Array.from(this.teacherShifts.entries()).filter(([, count]) => count > avgShifts + 2);
        const underworked = Array.from(this.teacherShifts.entries()).filter(([, count]) => count < avgShifts - 2);
        if (overworked.length > 0) {
            output += `⚠️  工作量較高的老師 (>${(avgShifts + 2).toFixed(1)} 更): ${overworked.map(([t]) => t).join(', ')}\n`;
        }
        if (underworked.length > 0) {
            output += `⚠️  工作量較低的老師 (<${(avgShifts - 2).toFixed(1)} 更): ${underworked.map(([t]) => t).join(', ')}\n`;
        }
        output += '\n';
        return output;
    }
    setSolveTime(time) {
        this.solveTime = time;
    }
    // 生成表格 HTML (舊版 - 保留)
    generateTableHTML() {
        let html = '<table class="result-table">';
        html += '<thead><tr><th>Day</th><th>Class</th><th>Shift</th><th>Teacher</th></tr></thead>';
        html += '<tbody>';
        const sortedAssignments = [...this.assignments].sort((a, b) => {
            if (a.day !== b.day)
                return a.day - b.day;
            if (a.classNum !== b.classNum)
                return a.classNum - b.classNum;
            return a.shift - b.shift;
        });
        sortedAssignments.forEach(a => {
            html += `<tr>`;
            html += `<td>${a.day + 1}</td>`;
            html += `<td>${a.classNum + 1}</td>`;
            html += `<td>${a.shift + 1}</td>`;
            html += `<td>${a.teacher}</td>`;
            html += `</tr>`;
        });
        html += '</tbody></table>';
        return html;
    }
    // 生成監考表 CSV (Day x Shift 為行, Class 為列)
    generateScheduleTableCSV() {
        // 計算最大班數
        const maxClasses = Math.max(...this.config.classesPerDay);
        // 加上 BOM
        let csv = '\uFEFF';
        // Header: Day/Shift | Class 1 | Class 2 | ... | Class N
        csv += 'Day/Shift';
        for (let i = 1; i <= maxClasses; i++) {
            csv += `,Class ${i}`;
        }
        csv += '\n';
        // 建立查詢 Map: "day-class-shift" -> teacher
        const assignmentMap = new Map();
        this.assignments.forEach(a => {
            const key = `${a.day}-${a.classNum}-${a.shift}`;
            assignmentMap.set(key, a.teacher);
        });
        // 每一天,每一個 Shift
        for (let day = 0; day < this.config.numDays; day++) {
            const classCount = this.config.classesPerDay[day];
            for (let shift = 0; shift < this.config.shiftsPerClass; shift++) {
                // Row header: Day X SY
                csv += `Day ${day + 1} S${shift + 1}`;
                // 對於每一班
                for (let classNum = 0; classNum < maxClasses; classNum++) {
                    csv += ',';
                    // 如果這一天沒有這麼多班,且在左側,留空
                    if (classNum < maxClasses - classCount) {
                        // 留空 (向右對齊)
                        continue;
                    }
                    // 計算實際的班號 (從右對齊)
                    const actualClassNum = classNum - (maxClasses - classCount);
                    const key = `${day}-${actualClassNum}-${shift}`;
                    const teacher = assignmentMap.get(key);
                    if (teacher) {
                        csv += teacher;
                    }
                }
                csv += '\n';
            }
        }
        return csv;
    }
    // 生成監考表 HTML (Day x Shift 為行, Class 為列)
    generateScheduleTableHTML() {
        const maxClasses = Math.max(...this.config.classesPerDay);
        let html = '<table class="schedule-table">';
        // Header
        html += '<thead><tr><th>Day/Shift</th>';
        for (let i = 1; i <= maxClasses; i++) {
            html += `<th>Class ${i}</th>`;
        }
        html += '</tr></thead>';
        html += '<tbody>';
        // 建立查詢 Map
        const assignmentMap = new Map();
        this.assignments.forEach(a => {
            const key = `${a.day}-${a.classNum}-${a.shift}`;
            assignmentMap.set(key, a.teacher);
        });
        // 每一天,每一個 Shift
        for (let day = 0; day < this.config.numDays; day++) {
            const classCount = this.config.classesPerDay[day];
            for (let shift = 0; shift < this.config.shiftsPerClass; shift++) {
                html += '<tr>';
                // Row header
                html += `<td class="row-header">Day ${day + 1} S${shift + 1}</td>`;
                // 對於每一班
                for (let classNum = 0; classNum < maxClasses; classNum++) {
                    // 如果這一天沒有這麼多班,且在左側,留空
                    if (classNum < maxClasses - classCount) {
                        html += '<td class="empty"></td>';
                        continue;
                    }
                    // 計算實際的班號
                    const actualClassNum = classNum - (maxClasses - classCount);
                    const key = `${day}-${actualClassNum}-${shift}`;
                    const teacher = assignmentMap.get(key);
                    if (teacher) {
                        html += `<td class="teacher">${teacher}</td>`;
                    }
                    else {
                        html += '<td class="missing">?</td>';
                    }
                }
                html += '</tr>';
            }
        }
        html += '</tbody></table>';
        return html;
    }
}
