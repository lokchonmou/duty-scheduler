import Tagify from '@yaireo/tagify';
import '@yaireo/tagify/dist/tagify.css';
import './style.css';
import { GreedyDutySchedulerSolver } from './greedySolver';
// DOM 元素
const $ = (id) => document.getElementById(id);
// Tagify 實例
const tagifyInstances = {};
// 全域狀態
let currentStep = 1;
let teachers = [];
let teacherConstraints = {
    defaultMin: 2,
    defaultMax: 3,
    minShifts: { teachers: [], count: 3 },
    maxShifts: { teachers: [], count: 2 },
    noShifts: [],
    dayRestrictions: {}
};
let examConfig = {
    numDays: 5,
    shiftsPerClass: 2,
    classesPerDay: [22, 22, 22, 22, 8]
};
let constraintOptions = {
    maxShiftsPerDay: 1, // 老師每日最多更數
    consecutiveMode: 'strict' // 連續更數模式
};
// 初始化
function init() {
    setupStepNavigation();
    setupExamSettings();
    setupTeacherInput();
    setupTeacherConstraints();
    setupDayRestrictions();
    setupDefaultSettings();
    setupSolveButton();
    setupDownloadButton();
    setupDownloadScheduleTableButton();
}
// 步驟導航
function setupStepNavigation() {
    const stepNavBtns = document.querySelectorAll('.step-nav');
    stepNavBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const goto = parseInt(btn.getAttribute('data-goto') || '1');
            goToStep(goto);
        });
    });
}
function goToStep(step) {
    // 隱藏所有步驟
    document.querySelectorAll('.step-content').forEach(el => {
        el.classList.remove('active');
    });
    document.querySelectorAll('.step').forEach(el => {
        el.classList.remove('active');
    });
    // 顯示目標步驟
    const targetSection = $(`step${step}`);
    const targetIndicator = document.querySelector(`.step[data-step="${step}"]`);
    if (targetSection)
        targetSection.classList.add('active');
    if (targetIndicator)
        targetIndicator.classList.add('active');
    currentStep = step;
    // Step 3 自動執行驗證
    if (step === 3) {
        // 延遲一點執行,讓 DOM 完全渲染
        setTimeout(() => validateSchedule(), 100);
    }
    // Step 4 生成預覽摘要
    if (step === 4) {
        setTimeout(() => renderPreviewSummary(), 100);
    }
    // 滾動到頂部
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
// 考試設定
function setupExamSettings() {
    const numDaysInput = $('numDays');
    const shiftsPerClassInput = $('shiftsPerClass');
    const dailyClassesContainer = $('dailyClassesInputs');
    // 初始化每日班數輸入
    function updateDailyClassesInputs() {
        const numDays = parseInt(numDaysInput.value);
        examConfig.numDays = numDays;
        // 確保 classesPerDay 有足夠長度
        while (examConfig.classesPerDay.length < numDays) {
            examConfig.classesPerDay.push(22);
        }
        examConfig.classesPerDay = examConfig.classesPerDay.slice(0, numDays);
        // 生成輸入框
        dailyClassesContainer.innerHTML = '';
        for (let i = 0; i < numDays; i++) {
            const dayDiv = document.createElement('div');
            dayDiv.className = 'daily-class-input';
            dayDiv.innerHTML = `
        <label>Day ${i + 1} 班數</label>
        <input type="number" class="day-classes" data-day="${i}" value="${examConfig.classesPerDay[i]}" min="1" max="50">
      `;
            dailyClassesContainer.appendChild(dayDiv);
        }
        // 綁定事件
        dailyClassesContainer.querySelectorAll('.day-classes').forEach(input => {
            input.addEventListener('input', (e) => {
                const target = e.target;
                const day = parseInt(target.getAttribute('data-day') || '0');
                examConfig.classesPerDay[day] = parseInt(target.value);
            });
        });
    }
    // 初始化
    updateDailyClassesInputs();
    // 監聽天數變化
    numDaysInput.addEventListener('input', updateDailyClassesInputs);
    // 監聽更數變化
    shiftsPerClassInput.addEventListener('input', () => {
        examConfig.shiftsPerClass = parseInt(shiftsPerClassInput.value);
    });
    // 下一步按鈕
    const nextBtn = $('nextBtn');
    nextBtn?.addEventListener('click', () => {
        goToStep(2);
    });
}
// 設定老師輸入
function setupTeacherInput() {
    // 初始化主要老師名單 Tagify
    const teacherListInput = $('teacherList');
    if (teacherListInput) {
        tagifyInstances.main = new Tagify(teacherListInput, {
            delimiters: ',| ', // 逗號或空格分隔
            duplicates: false,
            trim: true,
            placeholder: '輸入老師名字,按逗號或空格新增...',
            dropdown: {
                enabled: 0 // 不顯示下拉建議
            }
        });
        // 更新計數 - 需要分別監聽 add 和 remove 事件
        const updateMain = () => {
            updateTagCount('main', 'teacherCount');
            updateGlobalTeachers();
        };
        tagifyInstances.main.on('add', updateMain);
        tagifyInstances.main.on('remove', updateMain);
        // 設置上傳按鈕
        setupFileUpload('uploadMainList', 'fileInputMain', 'main');
    }
    // 初始化最少更數老師 Tagify
    const minShiftsInput = $('minShiftsTeachers');
    if (minShiftsInput) {
        tagifyInstances.min = new Tagify(minShiftsInput, {
            delimiters: ',| ',
            duplicates: false,
            trim: true,
            placeholder: '輸入老師名字,按逗號或空格新增...',
            dropdown: { enabled: 0 }
        });
        const updateMin = () => {
            updateTagCount('min', 'minCount');
            updateConstraintTeachers('min');
        };
        tagifyInstances.min.on('add', updateMin);
        tagifyInstances.min.on('remove', updateMin);
        setupFileUpload('uploadMinList', 'fileInputMin', 'min');
    }
    // 初始化最多更數老師 Tagify
    const maxShiftsInput = $('maxShiftsTeachers');
    if (maxShiftsInput) {
        tagifyInstances.max = new Tagify(maxShiftsInput, {
            delimiters: ',| ',
            duplicates: false,
            trim: true,
            placeholder: '輸入老師名字,按逗號或空格新增...',
            dropdown: { enabled: 0 }
        });
        const updateMax = () => {
            updateTagCount('max', 'maxCount');
            updateConstraintTeachers('max');
        };
        tagifyInstances.max.on('add', updateMax);
        tagifyInstances.max.on('remove', updateMax);
        setupFileUpload('uploadMaxList', 'fileInputMax', 'max');
    }
    // 初始化不能有班老師 Tagify
    const noShiftsInput = $('noShiftsTeachers');
    if (noShiftsInput) {
        tagifyInstances.no = new Tagify(noShiftsInput, {
            delimiters: ',| ',
            duplicates: false,
            trim: true,
            placeholder: '輸入老師名字,按逗號或空格新增...',
            dropdown: { enabled: 0 }
        });
        const updateNo = () => {
            updateTagCount('no', 'noCount');
            updateConstraintTeachers('no');
        };
        tagifyInstances.no.on('add', updateNo);
        tagifyInstances.no.on('remove', updateNo);
        setupFileUpload('uploadNoList', 'fileInputNo', 'no');
    }
}
// 更新標籤計數
function updateTagCount(instanceKey, countElementId) {
    const instance = tagifyInstances[instanceKey];
    const countElement = $(countElementId);
    if (!instance || !countElement)
        return;
    const tagCount = instance.value.length;
    countElement.textContent = tagCount.toString();
}
// 從 Tagify 取得老師名單
function getTeachersFromTagify(instanceKey) {
    const instance = tagifyInstances[instanceKey];
    if (!instance)
        return [];
    return instance.value.map((tag) => tag.value);
}
// 更新全域老師列表
function updateGlobalTeachers() {
    teachers = getTeachersFromTagify('main');
}
// 更新約束老師列表
function updateConstraintTeachers(type) {
    const teacherList = getTeachersFromTagify(type);
    switch (type) {
        case 'min':
            teacherConstraints.minShifts.teachers = teacherList;
            break;
        case 'max':
            teacherConstraints.maxShifts.teachers = teacherList;
            break;
        case 'no':
            teacherConstraints.noShifts = teacherList;
            break;
    }
}
// 設置文件上傳
function setupFileUpload(buttonId, fileInputId, instanceKey) {
    const uploadBtn = $(buttonId);
    const fileInput = $(fileInputId);
    const instance = tagifyInstances[instanceKey];
    if (!uploadBtn || !fileInput || !instance)
        return;
    // 點擊按鈕觸發文件選擇
    uploadBtn.addEventListener('click', () => {
        fileInput.click();
    });
    // 文件選擇後處理
    fileInput.addEventListener('change', async (e) => {
        const target = e.target;
        const file = target.files?.[0];
        if (!file)
            return;
        try {
            const text = await file.text();
            const names = text
                .split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 0);
            // 取得現有標籤
            const existingTags = instance.value.map((tag) => tag.value);
            // 過濾重複名字
            const newNames = names.filter(name => !existingTags.includes(name));
            if (newNames.length === 0) {
                alert('檔案中的所有名字都已存在!');
                return;
            }
            // 顯示過濾資訊
            const duplicateCount = names.length - newNames.length;
            if (duplicateCount > 0) {
                alert(`已過濾 ${duplicateCount} 個重複名字,新增 ${newNames.length} 位老師`);
            }
            // 添加新標籤 (append 模式)
            instance.addTags(newNames);
            // 清空文件輸入
            target.value = '';
        }
        catch (error) {
            console.error('讀取檔案錯誤:', error);
            alert('讀取檔案失敗,請確認檔案格式正確');
        }
    });
}
// 更新老師數量 (舊版兼容)
function updateTeacherCount() {
    // 此函數已由 updateTagCount 取代,保留以兼容舊代碼
    updateTagCount('main', 'teacherCount');
}
// 設定老師約束
function setupTeacherConstraints() {
    // 約束計數的監聽 (數字輸入)
    const minShiftsCount = $('minShiftsCount');
    const maxShiftsCount = $('maxShiftsCount');
    if (minShiftsCount) {
        minShiftsCount.addEventListener('input', () => {
            teacherConstraints.minShifts.count = parseInt(minShiftsCount.value);
        });
    }
    if (maxShiftsCount) {
        maxShiftsCount.addEventListener('input', () => {
            teacherConstraints.maxShifts.count = parseInt(maxShiftsCount.value);
        });
    }
    // 老師名單已在 setupTeacherInput() 中透過 Tagify 處理
}
// 設定日期限制
function setupDayRestrictions() {
    const container = $('dayRestrictionsContainer');
    if (!container)
        return;
    function updateDayRestrictions() {
        if (!container)
            return;
        const numDays = examConfig.numDays;
        container.innerHTML = '';
        // 清理舊的 Tagify 實例
        for (let i = 0; i < 100; i++) {
            const key = `day${i}`;
            if (tagifyInstances[key]) {
                tagifyInstances[key]?.destroy();
                delete tagifyInstances[key];
            }
        }
        for (let day = 0; day < numDays; day++) {
            const dayBox = document.createElement('div');
            dayBox.className = 'day-restriction-box';
            dayBox.innerHTML = `
        <h4>📅 Day ${day + 1}</h4>
        <div class="tagify-header">
          <label>不能有班的老師</label>
          <button class="btn-upload" id="uploadDay${day}">📤 上傳 txt</button>
          <input type="file" id="fileInputDay${day}" accept=".txt" hidden>
        </div>
        <input 
          id="dayRestriction${day}"
          class="tagify-input day-restriction-input" 
          data-day="${day}"
          placeholder="輸入老師名字,按逗號或空格新增..."
        />
        <div class="teacher-count">已設定: <span id="dayCount${day}">0</span> 位老師</div>
      `;
            container.appendChild(dayBox);
            // 初始化 Tagify
            const input = $(`dayRestriction${day}`);
            if (input) {
                const instanceKey = `day${day}`;
                tagifyInstances[instanceKey] = new Tagify(input, {
                    delimiters: ',| ',
                    duplicates: false,
                    trim: true,
                    placeholder: '輸入老師名字,按逗號或空格新增...',
                    dropdown: { enabled: 0 }
                });
                // 更新計數和全域狀態
                const updateDay = () => {
                    updateTagCount(instanceKey, `dayCount${day}`);
                    const teachers = getTeachersFromTagify(instanceKey);
                    teacherConstraints.dayRestrictions[day] = teachers;
                };
                tagifyInstances[instanceKey].on('add', updateDay);
                tagifyInstances[instanceKey].on('remove', updateDay);
                // 設置文件上傳
                setupFileUpload(`uploadDay${day}`, `fileInputDay${day}`, instanceKey);
            }
        }
    }
    // 監聽天數變化
    const numDaysInput = $('numDays');
    if (numDaysInput) {
        numDaysInput.addEventListener('input', updateDayRestrictions);
    }
    // 初始化
    updateDayRestrictions();
}
// 設定預設值 + 驗證 (Step 3)
function setupDefaultSettings() {
    // 預設更數
    const defaultMinShifts = $('defaultMinShifts');
    const defaultMaxShifts = $('defaultMaxShifts');
    if (defaultMinShifts) {
        defaultMinShifts.addEventListener('input', () => {
            teacherConstraints.defaultMin = parseInt(defaultMinShifts.value);
            validateSchedule();
        });
    }
    if (defaultMaxShifts) {
        defaultMaxShifts.addEventListener('input', () => {
            teacherConstraints.defaultMax = parseInt(defaultMaxShifts.value);
            validateSchedule();
        });
    }
    // 每日最多更數
    const maxShiftsPerDay = $('maxShiftsPerDay');
    if (maxShiftsPerDay) {
        maxShiftsPerDay.addEventListener('input', () => {
            constraintOptions.maxShiftsPerDay = parseInt(maxShiftsPerDay.value);
            validateSchedule();
        });
    }
    // 連續更數模式
    const consecutiveModeRadios = document.querySelectorAll('input[name="consecutiveMode"]');
    consecutiveModeRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            const target = e.target;
            constraintOptions.consecutiveMode = target.value;
            validateSchedule();
        });
    });
}
// 驗證排班可行性
function validateSchedule() {
    const validationResults = $('validationResults');
    if (!validationResults)
        return;
    const results = [];
    // === 基本數據檢查 ===
    // 0. 檢查是否有老師
    if (teachers.length === 0) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `未輸入老師名單`,
            detail: `請在 Step 2 輸入至少一位老師`
        });
        renderValidationResults(results);
        updateNextButtonState(results);
        return;
    }
    // 計算總更數
    const totalShifts = examConfig.classesPerDay.reduce((sum, classes) => sum + classes * examConfig.shiftsPerClass, 0);
    // 計算可用老師
    const availableTeachers = teachers.filter(t => !teacherConstraints.noShifts.includes(t));
    const availableCount = availableTeachers.length;
    // 1. 總更數檢查
    results.push({
        type: 'success',
        icon: '📊',
        message: `總更數: ${totalShifts} 更`,
        detail: `${examConfig.classesPerDay.join('+')} 班 × ${examConfig.shiftsPerClass} 更/班`
    });
    // === 老師數量與可行性檢查 ===
    // 2. 可用老師檢查
    if (availableCount === 0) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `沒有可用老師`,
            detail: `所有老師都在「不能有班」名單中`
        });
        renderValidationResults(results);
        updateNextButtonState(results);
        return;
    }
    results.push({
        type: 'success',
        icon: '👥',
        message: `可用老師: ${availableCount} 位`,
        detail: `總共 ${teachers.length} 位,不能有班 ${teacherConstraints.noShifts.length} 位`
    });
    // 3. 老師數量基本檢查
    const minTeachersNeeded = Math.ceil(totalShifts / teacherConstraints.defaultMax);
    const maxTeachersNeeded = Math.ceil(totalShifts / teacherConstraints.defaultMin);
    if (availableCount < minTeachersNeeded) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `老師數量嚴重不足`,
            detail: `以每人最多 ${teacherConstraints.defaultMax} 更計算,至少需要 ${minTeachersNeeded} 位,目前僅 ${availableCount} 位`
        });
    }
    else if (availableCount > maxTeachersNeeded) {
        results.push({
            type: 'warning',
            icon: '⚠️',
            message: `老師數量過多`,
            detail: `以每人最少 ${teacherConstraints.defaultMin} 更計算,最多需要 ${maxTeachersNeeded} 位,目前有 ${availableCount} 位 (部分老師可能無法達到最少更數)`
        });
    }
    else {
        results.push({
            type: 'success',
            icon: '✅',
            message: `老師數量合理`,
            detail: `需求範圍: ${minTeachersNeeded}-${maxTeachersNeeded} 位`
        });
    }
    // === 特定老師約束檢查 ===
    // 4. 特定老師有效性檢查
    const minShiftsTeachers = teacherConstraints.minShifts.teachers.filter(t => teachers.includes(t));
    const maxShiftsTeachers = teacherConstraints.maxShifts.teachers.filter(t => teachers.includes(t));
    const noShiftsTeachers = teacherConstraints.noShifts.filter(t => teachers.includes(t));
    // 檢查無效的老師名字
    const invalidMinTeachers = teacherConstraints.minShifts.teachers.filter(t => !teachers.includes(t));
    const invalidMaxTeachers = teacherConstraints.maxShifts.teachers.filter(t => !teachers.includes(t));
    const invalidNoTeachers = teacherConstraints.noShifts.filter(t => !teachers.includes(t));
    if (invalidMinTeachers.length > 0 || invalidMaxTeachers.length > 0 || invalidNoTeachers.length > 0) {
        const invalidList = [...invalidMinTeachers, ...invalidMaxTeachers, ...invalidNoTeachers];
        results.push({
            type: 'warning',
            icon: '⚠️',
            message: `約束中有無效的老師名字`,
            detail: `${invalidList.join(', ')} 不在主要老師名單中,將被忽略`
        });
    }
    // 5. 特定老師重複檢查
    const minSet = new Set(minShiftsTeachers);
    const maxSet = new Set(maxShiftsTeachers);
    const noSet = new Set(noShiftsTeachers);
    const minMaxOverlap = minShiftsTeachers.filter(t => maxSet.has(t));
    const minNoOverlap = minShiftsTeachers.filter(t => noSet.has(t));
    const maxNoOverlap = maxShiftsTeachers.filter(t => noSet.has(t));
    if (minMaxOverlap.length > 0) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `老師同時在「最少」和「最多」名單`,
            detail: `${minMaxOverlap.join(', ')} - 這會產生衝突`
        });
    }
    if (minNoOverlap.length > 0) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `老師同時在「最少更數」和「不能有班」`,
            detail: `${minNoOverlap.join(', ')} - 這是矛盾的`
        });
    }
    if (maxNoOverlap.length > 0) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `老師同時在「最多更數」和「不能有班」`,
            detail: `${maxNoOverlap.join(', ')} - 這是矛盾的`
        });
    }
    // 6. 特定老師約束合理性檢查
    // 只檢查是否超過總更數 (允許跳出預設上下限)
    if (teacherConstraints.minShifts.count > totalShifts) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `「最少更數」超過總更數`,
            detail: `要求每人 ${teacherConstraints.minShifts.count} 更,但總共只有 ${totalShifts} 更`
        });
    }
    // === 更數分配可行性檢查 ===
    const specialTeachers = new Set([...minShiftsTeachers, ...maxShiftsTeachers, ...noShiftsTeachers]);
    const normalTeachers = availableTeachers.filter(t => !specialTeachers.has(t));
    // 7. 計算特定約束老師的更數範圍
    const minRequiredShifts = minShiftsTeachers.length * teacherConstraints.minShifts.count;
    const maxAllowedShifts = maxShiftsTeachers.length * teacherConstraints.maxShifts.count;
    // 檢查最少更數是否可滿足
    if (minRequiredShifts > totalShifts) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `「最少更數」老師需求超出總更數`,
            detail: `${minShiftsTeachers.length} 位老師 × ${teacherConstraints.minShifts.count} 更 = ${minRequiredShifts} 更 > 總共 ${totalShifts} 更`
        });
    }
    // 8. 其他老師更數分配檢查
    // 計算方式:總更數 - (有 minShifts 約束的老師的最少更數) - (有 maxShifts 約束的老師可能分配的更數)
    // 剩餘更數由「其他老師」(無特定約束) 和「有 minShifts 約束但可超過最少值的老師」共同承擔
    // 簡化計算:假設有 minShifts 的老師先拿走最少更數,剩下的由其他人分配
    const remainingShifts = totalShifts - minRequiredShifts;
    const otherTeachersCount = normalTeachers.length + maxShiftsTeachers.length;
    if (otherTeachersCount > 0) {
        const otherTeachersMin = normalTeachers.length * teacherConstraints.defaultMin;
        const otherTeachersMax = normalTeachers.length * teacherConstraints.defaultMax + maxShiftsTeachers.length * teacherConstraints.maxShifts.count;
        if (remainingShifts < otherTeachersMin) {
            results.push({
                type: 'warning',
                icon: '⚠️',
                message: `特定「最少更數」老師佔用過多`,
                detail: `${minShiftsTeachers.length} 位老師保證 ${minRequiredShifts} 更,剩餘 ${remainingShifts} 更,但其他 ${otherTeachersCount} 位老師需至少 ${otherTeachersMin} 更`
            });
        }
        else if (remainingShifts > otherTeachersMax) {
            results.push({
                type: 'error',
                icon: '❌',
                message: `其他老師無法負荷剩餘更數`,
                detail: `${minShiftsTeachers.length} 位老師保證 ${minRequiredShifts} 更,剩餘 ${remainingShifts} 更,但其他 ${otherTeachersCount} 位老師最多只能 ${otherTeachersMax} 更`
            });
        }
        else {
            results.push({
                type: 'success',
                icon: '✅',
                message: `更數分配可行`,
                detail: `${minShiftsTeachers.length > 0 ? minShiftsTeachers.length + ' 位老師保證 ' + minRequiredShifts + ' 更,' : ''}其他 ${otherTeachersCount} 位老師可分配 ${remainingShifts} 更`
            });
        }
    }
    else if (minRequiredShifts < totalShifts) {
        // 只有 minShifts 老師,但他們的最少更數 < 總更數
        const excessShifts = totalShifts - minRequiredShifts;
        results.push({
            type: 'warning',
            icon: '⚠️',
            message: `只有「最少更數」老師,需超過最少值`,
            detail: `${minShiftsTeachers.length} 位老師保證 ${minRequiredShifts} 更,還有 ${excessShifts} 更需由這些老師承擔 (每人需多 ${Math.ceil(excessShifts / minShiftsTeachers.length)} 更)`
        });
    }
    else if (minRequiredShifts === totalShifts) {
        results.push({
            type: 'success',
            icon: '✅',
            message: `更數剛好分配完畢`,
            detail: `${minShiftsTeachers.length} 位老師 × ${teacherConstraints.minShifts.count} 更 = ${totalShifts} 更`
        });
    }
    // === 每日更數約束檢查 ===
    // 9. 每日更數限制
    if (constraintOptions.maxShiftsPerDay > 1) {
        const mode = constraintOptions.consecutiveMode === 'strict' ? '必須連續' : '允許間隔';
        // 檢查是否超過每班更數
        if (constraintOptions.maxShiftsPerDay > examConfig.shiftsPerClass) {
            results.push({
                type: 'error',
                icon: '❌',
                message: `每日更數超過每班更數`,
                detail: `每日允許 ${constraintOptions.maxShiftsPerDay} 更,但每班只有 ${examConfig.shiftsPerClass} 更 (同班無法達成)`
            });
        }
        else {
            results.push({
                type: 'success',
                icon: '📅',
                message: `每日更數限制: 最多 ${constraintOptions.maxShiftsPerDay} 更`,
                detail: `同班連續模式: ${mode}`
            });
        }
    }
    // 10. 每日老師需求檢查
    for (let day = 0; day < examConfig.numDays; day++) {
        const dayClasses = examConfig.classesPerDay[day];
        const dayShifts = dayClasses * examConfig.shiftsPerClass;
        const dayRestrictedTeachers = teacherConstraints.dayRestrictions[day] || [];
        const dayAvailableTeachers = availableTeachers.filter(t => !dayRestrictedTeachers.includes(t));
        // 考慮每日更數限制
        const maxShiftsPerTeacher = constraintOptions.maxShiftsPerDay;
        const minTeachersNeededThisDay = Math.ceil(dayShifts / maxShiftsPerTeacher);
        const maxPossibleShiftsThisDay = dayAvailableTeachers.length * maxShiftsPerTeacher;
        if (dayAvailableTeachers.length < minTeachersNeededThisDay) {
            results.push({
                type: 'error',
                icon: '❌',
                message: `Day ${day + 1} 可用老師不足`,
                detail: `需要 ${dayShifts} 更 ÷ ${maxShiftsPerTeacher} 更/人 = 至少 ${minTeachersNeededThisDay} 位,但只有 ${dayAvailableTeachers.length} 位可用`
            });
        }
        else if (maxPossibleShiftsThisDay < dayShifts) {
            results.push({
                type: 'error',
                icon: '❌',
                message: `Day ${day + 1} 更數無法滿足`,
                detail: `需要 ${dayShifts} 更,但 ${dayAvailableTeachers.length} 位可用老師 × ${maxShiftsPerTeacher} 更/人 = 最多 ${maxPossibleShiftsThisDay} 更`
            });
        }
    }
    // 11. 個別老師可行性檢查 (特定約束老師能否達成目標)
    // 檢查有 minShifts 約束的老師是否有足夠可用日期
    for (const teacher of minShiftsTeachers) {
        const unavailableDays = [];
        for (let day = 0; day < examConfig.numDays; day++) {
            const dayRestrictedTeachers = teacherConstraints.dayRestrictions[day] || [];
            if (dayRestrictedTeachers.includes(teacher)) {
                unavailableDays.push(day + 1);
            }
        }
        const availableDays = examConfig.numDays - unavailableDays.length;
        const maxPossibleShifts = availableDays * constraintOptions.maxShiftsPerDay;
        if (maxPossibleShifts < teacherConstraints.minShifts.count) {
            results.push({
                type: 'error',
                icon: '❌',
                message: `${teacher} 無法達成最少更數`,
                detail: `要求 ${teacherConstraints.minShifts.count} 更,但只有 ${availableDays} 天可用 (Day ${unavailableDays.join(', ')} 不可用) × ${constraintOptions.maxShiftsPerDay} 更/天 = 最多 ${maxPossibleShifts} 更`
            });
        }
    }
    // 檢查有 maxShifts 約束的老師是否有足夠可用日期承擔可能的分配
    for (const teacher of maxShiftsTeachers) {
        const unavailableDays = [];
        for (let day = 0; day < examConfig.numDays; day++) {
            const dayRestrictedTeachers = teacherConstraints.dayRestrictions[day] || [];
            if (dayRestrictedTeachers.includes(teacher)) {
                unavailableDays.push(day + 1);
            }
        }
        const availableDays = examConfig.numDays - unavailableDays.length;
        if (availableDays === 0 && teacherConstraints.maxShifts.count > 0) {
            results.push({
                type: 'warning',
                icon: '⚠️',
                message: `${teacher} 沒有可用日期`,
                detail: `所有 ${examConfig.numDays} 天都在日期限制中,無法分配任何更數 (maxShifts: ${teacherConstraints.maxShifts.count})`
            });
        }
    }
    // === 預設值合理性檢查 ===
    // 12. 預設最少/最多更數合理性
    if (teacherConstraints.defaultMin > teacherConstraints.defaultMax) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `預設最少更數 > 最多更數`,
            detail: `最少 ${teacherConstraints.defaultMin} 更 > 最多 ${teacherConstraints.defaultMax} 更 (矛盾)`
        });
    }
    if (teacherConstraints.defaultMin < 0 || teacherConstraints.defaultMax < 0) {
        results.push({
            type: 'error',
            icon: '❌',
            message: `預設更數不能為負數`,
            detail: `最少 ${teacherConstraints.defaultMin} 更,最多 ${teacherConstraints.defaultMax} 更`
        });
    }
    if (teacherConstraints.defaultMax > totalShifts) {
        results.push({
            type: 'warning',
            icon: '⚠️',
            message: `預設最多更數超過總更數`,
            detail: `設定 ${teacherConstraints.defaultMax} 更,但總共只有 ${totalShifts} 更 (無影響但不必要)`
        });
    }
    // 渲染結果
    renderValidationResults(results);
    updateNextButtonState(results);
}
// 渲染驗證結果
function renderValidationResults(results) {
    const validationResults = $('validationResults');
    const validationSummary = $('validationSummary');
    if (!validationResults)
        return;
    // 計算統計
    const successCount = results.filter(r => r.type === 'success').length;
    const warningCount = results.filter(r => r.type === 'warning').length;
    const errorCount = results.filter(r => r.type === 'error').length;
    // 更新摘要
    if (validationSummary) {
        const successCountEl = $('successCount');
        const warningCountEl = $('warningCount');
        const errorCountEl = $('errorCount');
        if (successCountEl)
            successCountEl.textContent = successCount.toString();
        if (warningCountEl)
            warningCountEl.textContent = warningCount.toString();
        if (errorCountEl)
            errorCountEl.textContent = errorCount.toString();
        validationSummary.style.display = results.length > 0 ? 'flex' : 'none';
    }
    // 渲染結果列表
    if (results.length === 0) {
        validationResults.innerHTML = '<div class="placeholder">請完成 Step 1 和 Step 2 的設定後,系統會自動驗證</div>';
    }
    else {
        validationResults.innerHTML = results.map(r => `
      <div class="validation-item ${r.type}">
        <div class="validation-icon">${r.icon}</div>
        <div class="validation-content">
          <div class="validation-text">${r.message}</div>
          ${r.detail ? `<div class="validation-detail">${r.detail}</div>` : ''}
        </div>
      </div>
    `).join('');
    }
}
// 生成 Step 4 預覽摘要
function renderPreviewSummary() {
    const previewSummary = $('previewSummary');
    if (!previewSummary)
        return;
    const totalShifts = examConfig.classesPerDay.reduce((sum, classes) => sum + classes, 0) * examConfig.shiftsPerClass;
    const availableTeachers = teachers.filter(t => !teacherConstraints.noShifts.includes(t));
    // 計算有特定約束的老師
    const minShiftsTeachers = teacherConstraints.minShifts.teachers.filter(t => teachers.includes(t));
    const maxShiftsTeachers = teacherConstraints.maxShifts.teachers.filter(t => teachers.includes(t));
    const noShiftsTeachers = teacherConstraints.noShifts.filter(t => teachers.includes(t));
    const html = `
    <!-- 基本設定 -->
    <div class="preview-group">
      <h4>📅 考試設定</h4>
      <div class="preview-item">
        <span class="preview-label">考試天數</span>
        <span class="preview-value highlight">${examConfig.numDays} 天</span>
      </div>
      <div class="preview-item">
        <span class="preview-label">每班更數</span>
        <span class="preview-value highlight">${examConfig.shiftsPerClass} 更</span>
      </div>
      <div class="preview-item">
        <span class="preview-label">每日班數</span>
        <span class="preview-value">${examConfig.classesPerDay.join(', ')}</span>
      </div>
      <div class="preview-item">
        <span class="preview-label"><strong>總更數</strong></span>
        <span class="preview-value highlight"><strong>${totalShifts} 更</strong></span>
      </div>
    </div>

    <!-- 老師名單 -->
    <div class="preview-group">
      <h4>👥 老師名單</h4>
      <div class="preview-item">
        <span class="preview-label">全體老師</span>
        <span class="preview-tag count">${teachers.length} 位</span>
      </div>
      <div class="preview-item">
        <span class="preview-label">可用老師 (扣除不能有班)</span>
        <span class="preview-tag count">${availableTeachers.length} 位</span>
      </div>
      ${teachers.length > 0 && teachers.length <= 20 ? `
      <div class="preview-item">
        <span class="preview-label">名單預覽</span>
        <div class="preview-list">
          ${teachers.slice(0, 20).map(t => `<span class="preview-tag">${t}</span>`).join('')}
        </div>
      </div>
      ` : ''}
    </div>

    <!-- 特定老師約束 -->
    <div class="preview-group">
      <h4>⚙️ 特定老師約束</h4>
      <div class="preview-item">
        <span class="preview-label">✅ 最少更數老師 (${teacherConstraints.minShifts.count} 更)</span>
        <span class="preview-tag count">${minShiftsTeachers.length} 位</span>
      </div>
      ${minShiftsTeachers.length > 0 && minShiftsTeachers.length <= 10 ? `
      <div class="preview-list">
        ${minShiftsTeachers.map(t => `<span class="preview-tag">${t}</span>`).join('')}
      </div>
      ` : ''}
      
      <div class="preview-item">
        <span class="preview-label">🚫 最多更數老師 (${teacherConstraints.maxShifts.count} 更)</span>
        <span class="preview-tag count">${maxShiftsTeachers.length} 位</span>
      </div>
      ${maxShiftsTeachers.length > 0 && maxShiftsTeachers.length <= 10 ? `
      <div class="preview-list">
        ${maxShiftsTeachers.map(t => `<span class="preview-tag">${t}</span>`).join('')}
      </div>
      ` : ''}
      
      <div class="preview-item">
        <span class="preview-label">❌ 不能有班老師</span>
        <span class="preview-tag count">${noShiftsTeachers.length} 位</span>
      </div>
      ${noShiftsTeachers.length > 0 && noShiftsTeachers.length <= 10 ? `
      <div class="preview-list">
        ${noShiftsTeachers.map(t => `<span class="preview-tag">${t}</span>`).join('')}
      </div>
      ` : ''}
    </div>

    <!-- 日期限制 -->
    ${Object.keys(teacherConstraints.dayRestrictions).length > 0 ? `
    <div class="preview-group">
      <h4>📆 日期限制</h4>
      ${Object.entries(teacherConstraints.dayRestrictions).map(([day, teachers]) => {
        if (teachers.length === 0)
            return '';
        return `
        <div class="preview-item">
          <span class="preview-label">Day ${parseInt(day) + 1} 不能有班</span>
          <span class="preview-tag count">${teachers.length} 位</span>
        </div>
        ${teachers.length <= 10 ? `
        <div class="preview-list">
          ${teachers.map(t => `<span class="preview-tag">${t}</span>`).join('')}
        </div>
        ` : ''}
        `;
    }).join('')}
    </div>
    ` : ''}

    <!-- 預設設定 -->
    <div class="preview-group">
      <h4>🎛️ 預設設定</h4>
      <div class="preview-item">
        <span class="preview-label">其他老師預設更數</span>
        <span class="preview-value">${teacherConstraints.defaultMin} - ${teacherConstraints.defaultMax} 更</span>
      </div>
      <div class="preview-item">
        <span class="preview-label">每日最多更數</span>
        <span class="preview-value highlight">${constraintOptions.maxShiftsPerDay} 更/天</span>
      </div>
      <div class="preview-item">
        <span class="preview-label">同班連續更數模式</span>
        <span class="preview-value">${constraintOptions.consecutiveMode === 'strict' ? '必須連續' : '允許間隔'}</span>
      </div>
    </div>

    <!-- 快捷修改按鈕 -->
    <div class="preview-group">
      <h4>🔧 快捷修改</h4>
      <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
        <button class="quick-edit-btn" onclick="goToStep(1)">← 修改考試設定</button>
        <button class="quick-edit-btn" onclick="goToStep(2)">← 修改老師名單</button>
        <button class="quick-edit-btn" onclick="goToStep(3)">← 修改預設值</button>
      </div>
    </div>
  `;
    previewSummary.innerHTML = html;
}
// 更新下一步按鈕狀態
function updateNextButtonState(results) {
    const nextBtn = document.querySelector('#step3 .step-nav[data-goto="4"]');
    if (!nextBtn)
        return;
    const hasError = results.some(r => r.type === 'error');
    const hasNoTeachers = teachers.length === 0;
    if (hasError || hasNoTeachers) {
        nextBtn.disabled = true;
        nextBtn.style.opacity = '0.5';
        nextBtn.style.cursor = 'not-allowed';
    }
    else {
        nextBtn.disabled = false;
        nextBtn.style.opacity = '1';
        nextBtn.style.cursor = 'pointer';
    }
}
// 設定求解按鈕
// 設定求解按鈕
function setupSolveButton() {
    const solveBtn = $('solveBtn');
    const progress = $('progress');
    if (!solveBtn || !progress)
        return;
    solveBtn.addEventListener('click', async () => {
        if (teachers.length === 0) {
            alert('請先輸入老師名單');
            return;
        }
        // 顯示進度
        progress.classList.remove('hidden');
        progress.textContent = '🔄 正在排更中...';
        solveBtn.disabled = true;
        try {
            // 準備求解器配置
            const config = {
                numDays: examConfig.numDays,
                shiftsPerClass: examConfig.shiftsPerClass,
                classesPerDay: examConfig.classesPerDay,
                teachers: teachers,
                constraints: teacherConstraints,
                options: constraintOptions
            };
            // 執行求解 (延遲執行讓 UI 更新)
            const result = await new Promise((resolve) => {
                setTimeout(() => {
                    const solver = new GreedyDutySchedulerSolver(config);
                    const solveResult = solver.solve();
                    if (solveResult.success) {
                        solver.setSolveTime(solveResult.solveTime);
                        // 儲存 solver 實例供後續使用
                        window.__currentSolver = solver;
                    }
                    resolve(solveResult);
                }, 100);
            });
            if (result.success) {
                const solver = window.__currentSolver;
                // 顯示結果
                showResult(solver.formatResult(), solver.generateValidationReportText(), solver.generateCSV());
                progress.textContent = '✅ ' + result.message + ` (耗時 ${result.solveTime.toFixed(2)}ms)`;
                setTimeout(() => {
                    progress.classList.add('hidden');
                }, 5000);
            }
            else {
                throw new Error(result.message);
            }
        }
        catch (error) {
            progress.textContent = '❌ 排更失敗';
            progress.classList.remove('hidden');
            alert('排更失敗:\n' + (error instanceof Error ? error.message : '未知錯誤'));
            setTimeout(() => {
                progress.classList.add('hidden');
            }, 3000);
        }
        finally {
            solveBtn.disabled = false;
        }
    });
}
// 顯示結果
function showResult(scheduleText, validationReport, csvData) {
    const resultPreview = $('resultPreview');
    const validationPreview = $('validationPreview');
    const scheduleTablePreview = $('scheduleTablePreview');
    const resultSection = $('resultSection');
    if (!resultPreview || !resultSection)
        return;
    // 顯示排更結果
    resultPreview.textContent = scheduleText;
    // 顯示驗證報告
    if (validationPreview) {
        validationPreview.textContent = validationReport;
    }
    // 顯示監考表 HTML
    if (scheduleTablePreview) {
        const solver = window.__currentSolver;
        if (solver) {
            scheduleTablePreview.innerHTML = solver.generateScheduleTableHTML();
        }
    }
    resultSection.classList.remove('hidden');
    // 儲存 CSV 數據供下載使用
    window.__csvData = csvData;
    // 滾動到結果區
    resultSection.scrollIntoView({ behavior: 'smooth' });
}
// 設定下載按鈕 (原始 CSV)
function setupDownloadButton() {
    const downloadBtn = $('downloadBtn');
    if (!downloadBtn)
        return;
    downloadBtn.addEventListener('click', () => {
        const csvData = window.__csvData;
        if (!csvData) {
            alert('尚未產生排更結果');
            return;
        }
        const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `duty-schedule-detail-${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    });
}
// 設定下載監考表按鈕
function setupDownloadScheduleTableButton() {
    const downloadTableBtn = $('downloadScheduleTableBtn');
    if (!downloadTableBtn)
        return;
    downloadTableBtn.addEventListener('click', () => {
        const solver = window.__currentSolver;
        if (!solver) {
            alert('尚未產生排更結果');
            return;
        }
        const csvData = solver.generateScheduleTableCSV();
        const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `duty-schedule-table-${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    });
}
// 啟動
init();
