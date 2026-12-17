/* ==========================================================
   하루 한 손말 — Teachable Machine으로 배우는 수어
   ----------------------------------------------------------
   1. 설정        5. DAY 목록 화면
   2. 학습 데이터   6. AI 모델과 카메라 준비
   3. 상태 변수     7. 학습 화면 (카운트다운 → 인식 → 판정)
   4. 저장 기능     8. 결과 화면
                   9. 버튼 이벤트 연결
   ========================================================== */


/* ========== 1. 설정 ========== */

// Teachable Machine에서 내보낸 내 모델 주소
const MODEL_URL = "https://teachablemachine.withgoogle.com/models/dJAPfOKZF/";

const PASS_RATE = 0.8;   // 일치율이 80% 이상이면 성공
const HOLD_TIME = 700;   // 80% 이상을 0.7초 동안 유지해야 성공 (잠깐 튀는 값 때문에 잘못 넘어가는 것 방지)
const NEAR_RATE = 0.4;   // 일치율이 40% 이상이면 '조금만 더!'
const CLOSE_GAP = 0.15;  // 다른 손 모양과 15% 이내로 비슷하면 '조금만 더!'
const SAVE_KEY = "sonmal-progress"; // 브라우저에 학습 기록을 저장할 이름


/* ========== 2. 학습 데이터 ========== */
// label : Teachable Machine의 클래스 이름 (정확히 같아야 해요!)
// stars : 난이도 (별 1~5개)
// open  : true면 학습 가능, false면 '준비 중'

const DAYS = [
  {
    day: 1, title: "지문자 첫걸음", desc: "한글 자음 ㄱ · ㄴ · ㄷ", stars: 1, open: true,
    signs: [
      { label: "ㄱ", name: "ㄱ", sub: "기역", image: "images/g.svg",
        desc: "엄지와 검지를 펴요. 검지는 아래로, 엄지는 옆으로 향하게 하고 손등이 앞을 보게 해요." },
      { label: "ㄴ", name: "ㄴ", sub: "니은", image: "images/n.svg",
        desc: "엄지와 검지를 펴요. 엄지는 위로, 검지는 옆으로 향하게 하고 손등이 앞을 보게 해요." },
      { label: "ㄷ", name: "ㄷ", sub: "디귿", image: "images/d.svg",
        desc: "검지와 중지를 펴서 벌리고, 손가락 끝이 옆을 향하게 해요. 손등이 앞을 보게 해요." }
    ]
  },
  {
    day: 2, title: "마음을 전해요", desc: "좋아요 · I LOVE YOU", stars: 1, open: true,
    signs: [
      { label: "좋아요", name: "좋아요", sub: "", image: "images/good.svg",
        desc: "주먹을 쥐고, 엄지와 검지 쪽 옆면을 코에 대요." },
      { label: "I", name: "I", sub: "나", image: "images/i.svg",
        desc: "주먹을 쥐고 새끼손가락만 위로 세워요. 손바닥이 앞을 보게 해요." },
      { label: "LOVE", name: "LOVE", sub: "L", image: "images/love.svg",
        desc: "엄지와 검지만 펴서 L자를 만들어요. 손바닥이 앞을 보게 해요." },
      { label: "YOU", name: "YOU", sub: "Y", image: "images/you.svg",
        desc: "엄지와 새끼손가락만 펴요. 손바닥이 앞을 보게 해요." }
    ],
    tip: "💡 I · L · Y 세 손 모양을 한 손에 합치면(엄지·검지·새끼 펴기) 'I LOVE YOU' 손 모양이 돼요!"
  },
  { day: 3,  title: "지문자 이어가기", desc: "ㄹ · ㅁ · ㅂ",     stars: 2, open: false },
  { day: 4,  title: "지문자 마무리",   desc: "ㅅ · ㅇ · ㅈ",     stars: 2, open: false },
  { day: 5,  title: "숫자 세기",       desc: "1부터 5까지",      stars: 3, open: false },
  { day: 6,  title: "반갑게 인사",     desc: "안녕 · 감사 · 미안", stars: 3, open: false },
  { day: 7,  title: "내 마음 표현",    desc: "기쁨 · 슬픔 · 괜찮다", stars: 4, open: false },
  { day: 8,  title: "우리 가족",       desc: "엄마 · 아빠 · 친구", stars: 4, open: false },
  { day: 9,  title: "일상 대화",       desc: "화장실 · 물 · 밥",  stars: 5, open: false },
  { day: 10, title: "자기소개",        desc: "나 · 이름 · 반갑다", stars: 5, open: false }
];


/* ========== 3. 상태 변수 ========== */

let model = null;        // Teachable Machine 모델
let webcam = null;       // 웹캠
let loopStarted = false; // 반복 실행이 시작됐는지

let currentDay = null;   // 지금 학습 중인 DAY 데이터
let signIndex = 0;       // 지금 몇 번째 수어인지 (0부터 시작)
let results = [];        // 수어별 결과 { passed: 성공 여부, best: 최고 일치율 }

// 지금 단계: "loading" 준비 중 / "countdown" 3,2,1 / "practice" 따라 하는 중 / "success" 성공 / "stop" 멈춤
let phase = "stop";

let smoothRates = {};    // 흔들림을 줄인 일치율 (단어 이름 → 0~1)
let holdStart = 0;       // 80%를 넘기 시작한 시각
let countdownTimer = null;
let nextTimer = null;


/* ========== 4. 저장 기능 (브라우저 localStorage) ========== */
// 저장 모양: { "1": ["ㄱ", "ㄴ"], "2": ["좋아요"] } → DAY별로 성공한 수어 목록

function loadProgress() {
  try {
    const saved = localStorage.getItem(SAVE_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch (error) {
    return {}; // 저장소를 못 쓰는 환경이면 빈 기록으로 시작
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch (error) {
    // 저장이 안 되는 환경이면 그냥 넘어가요
  }
}

// 성공한 수어를 기록해요
function markPassed(dayNumber, label) {
  const progress = loadProgress();
  if (!progress[dayNumber]) progress[dayNumber] = [];
  if (!progress[dayNumber].includes(label)) progress[dayNumber].push(label);
  saveProgress(progress);
}

// 이 DAY에서 성공한 수어 개수
function countPassed(dayData) {
  const passedList = loadProgress()[dayData.day] || [];
  let count = 0;
  for (const sign of dayData.signs) {
    if (passedList.includes(sign.label)) count++;
  }
  return count;
}

// DAY의 모든 수어를 성공했는지
function isDayDone(dayData) {
  return dayData.open && countPassed(dayData) === dayData.signs.length;
}


/* ========== 공통 도구 ========== */

function $(id) {
  return document.getElementById(id);
}

// 화면 바꾸기: 원하는 화면에만 active를 붙여요
function showScreen(screenId) {
  const screens = document.querySelectorAll(".screen");
  for (const screen of screens) {
    screen.classList.toggle("active", screen.id === screenId);
  }
  window.scrollTo(0, 0);
}

// 별 표시 만들기 (예: 2개 → ★★☆☆☆)
function makeStars(count) {
  let html = "";
  for (let i = 1; i <= 5; i++) {
    html += i <= count ? "★" : '<span class="off">★</span>';
  }
  return html;
}

function toPercent(rate) {
  return Math.round(rate * 100) + "%";
}

// 모든 DAY에 나오는 수어 이름 목록 (Teachable Machine 클래스 이름 확인용)
function allSignLabels() {
  const labels = [];
  for (const dayData of DAYS) {
    if (!dayData.signs) continue;
    for (const sign of dayData.signs) labels.push(sign.label);
  }
  return labels;
}


/* ========== 5. DAY 목록 화면 ========== */

function renderDays() {
  const grid = $("dayGrid");
  grid.innerHTML = "";

  let totalSigns = 0;
  let totalPassed = 0;

  for (const dayData of DAYS) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "day-card";

    let status;
    if (!dayData.open) {
      card.disabled = true;
      status = "🔒 준비 중";
    } else {
      const passed = countPassed(dayData);
      totalSigns += dayData.signs.length;
      totalPassed += passed;

      if (isDayDone(dayData)) {
        card.classList.add("done");
        status = "✓ 완료 · 다시 학습";
      } else if (passed > 0) {
        status = `이어서 학습 ${passed}/${dayData.signs.length}`;
      } else {
        status = "학습 시작";
      }
      card.addEventListener("click", function () {
        startDay(dayData.day);
      });
    }

    card.innerHTML = `
      <span class="day-number">DAY ${dayData.day}</span>
      <span class="day-title">${dayData.title}</span>
      <span class="day-desc">${dayData.desc}</span>
      <span class="stars" aria-label="난이도 별 ${dayData.stars}개">${makeStars(dayData.stars)}</span>
      <span class="day-status">${status}</span>`;
    grid.appendChild(card);
  }

  // 전체 진행률 (80% 이상 성공한 수어만 반영)
  const totalRate = totalSigns === 0 ? 0 : totalPassed / totalSigns;
  $("totalPercent").textContent = `${toPercent(totalRate)} (${totalPassed}/${totalSigns})`;
  $("totalBar").style.width = toPercent(totalRate);
}


/* ========== 6. AI 모델과 카메라 준비 ========== */

function showLoading(message) {
  $("loadingOverlay").classList.remove("hidden", "error");
  $("spinner").classList.remove("hidden");
  $("retryButton").classList.add("hidden");
  $("loadingText").textContent = message;
}

function showError(message) {
  $("loadingOverlay").classList.remove("hidden");
  $("loadingOverlay").classList.add("error");
  $("spinner").classList.add("hidden");
  $("retryButton").classList.remove("hidden");
  $("loadingText").textContent = message;
}

async function setupAI() {
  try {
    // 1) 모델 불러오기 (처음 한 번만)
    if (model === null) {
      showLoading("AI 모델을 불러오는 중이에요…");
      model = await tmImage.load(MODEL_URL + "model.json", MODEL_URL + "metadata.json");
      checkLabels();
    }

    // 2) 웹캠 켜기 (400 x 400, true = 거울처럼 좌우 반전)
    if (webcam === null) {
      showLoading("카메라를 켜는 중이에요…");
      const newWebcam = new tmImage.Webcam(400, 400, true);
      await newWebcam.setup();
      await newWebcam.play();
      webcam = newWebcam;
      $("webcamBox").innerHTML = "";
      $("webcamBox").appendChild(webcam.canvas);
    }

    $("loadingOverlay").classList.add("hidden");

    // 3) 화면을 계속 새로 그리는 반복 시작 (처음 한 번만)
    if (!loopStarted) {
      loopStarted = true;
      window.requestAnimationFrame(loop);
    }
    return true;
  } catch (error) {
    console.error(error);
    if (error && error.name === "NotAllowedError") {
      showError("카메라 권한이 막혀 있어요. 주소창 왼쪽 아이콘을 눌러 카메라를 '허용'으로 바꾼 뒤 다시 시도해 주세요.");
    } else {
      showError("AI 모델이나 카메라를 불러오지 못했어요. 인터넷 연결과 카메라를 확인하고 다시 시도해 주세요.");
    }
    return false;
  }
}

// 학습 데이터의 수어 이름이 모델 클래스 이름과 같은지 확인
function checkLabels() {
  const modelLabels = model.getClassLabels();
  const missing = [];
  for (const label of allSignLabels()) {
    if (!modelLabels.includes(label)) missing.push(label);
  }
  if (missing.length > 0) {
    $("labelWarning").textContent =
      `⚠️ 모델에 '${missing.join("', '")}' 클래스가 없어요. 모델 클래스: ${modelLabels.join(", ")}`;
    $("labelWarning").classList.remove("hidden");
  }
}

// 카메라 끄기 (학습 화면을 나가면 카메라 불도 꺼지게)
function stopCamera() {
  if (webcam !== null) {
    webcam.stop();
    webcam = null;
    $("webcamBox").innerHTML = "";
  }
}


/* ========== 7. 학습 화면 ========== */

async function startDay(dayNumber) {
  // DAY 데이터 찾기
  currentDay = null;
  for (const dayData of DAYS) {
    if (dayData.day === dayNumber) currentDay = dayData;
  }
  if (currentDay === null || !currentDay.open) return;

  // 결과 기록 초기화
  signIndex = 0;
  results = [];
  for (let i = 0; i < currentDay.signs.length; i++) {
    results.push({ passed: false, best: 0 });
  }

  $("lessonDay").textContent = `DAY ${currentDay.day}`;
  $("lessonTitle").textContent = currentDay.title;
  showScreen("screen-lesson");
  showSign();          // 첫 수어 그림을 먼저 보여주고
  phase = "loading";   // AI를 준비해요

  const ready = await setupAI();
  if (ready && phase === "loading") startCountdown();
  else if (phase === "stop") stopCamera(); // 준비하는 사이에 화면을 나갔으면 카메라를 꺼요
}

// 지금 수어의 그림과 설명 보여주기
function showSign() {
  const sign = currentDay.signs[signIndex];
  const total = currentDay.signs.length;

  $("signImage").src = sign.image;
  $("signImage").alt = `'${sign.name}' 수어 그림`;
  $("signName").innerHTML = sign.name + (sign.sub ? ` <small>${sign.sub}</small>` : "");
  $("signDesc").textContent = sign.desc;
  $("signStep").textContent = `${signIndex + 1} / ${total}`;
  $("nextButton").textContent = signIndex === total - 1 ? "결과 보기 →" : "다음 →";

  // 단계 점 표시
  let dots = "";
  for (let i = 0; i < total; i++) {
    let className = "";
    if (i === signIndex) className = "now";
    else if (results[i].passed) className = "passed";
    dots += `<i class="${className}"></i>`;
  }
  $("stepDots").innerHTML = dots;

  // 일치율, 문구 초기화
  $("stampOverlay").classList.add("hidden");
  updateMatch(0);
  setFeedback("start", "따라해보세요!", "그림과 같은 손 모양을 만들어 보세요");
  updateLessonProgress();
}

// 진행률: 80% 이상 성공한 수어만 반영
function updateLessonProgress() {
  let passedCount = 0;
  for (const result of results) {
    if (result.passed) passedCount++;
  }
  const rate = passedCount / results.length;
  $("lessonPercent").textContent = `${toPercent(rate)} (${passedCount}/${results.length})`;
  $("lessonBar").style.width = toPercent(rate);
}

// 3, 2, 1 카운트다운
function startCountdown() {
  phase = "countdown";
  let count = 3;

  const overlay = $("countdownOverlay");
  const number = $("countNumber");
  overlay.classList.remove("hidden");
  number.textContent = count;

  clearInterval(countdownTimer);
  countdownTimer = setInterval(function () {
    count--;
    if (count > 0) {
      number.textContent = count;
      // 숫자가 바뀔 때마다 튀어나오는 애니메이션 다시 실행
      number.style.animation = "none";
      void number.offsetWidth;
      number.style.animation = "";
    } else {
      clearInterval(countdownTimer);
      overlay.classList.add("hidden");
      smoothRates = {};
      holdStart = 0;
      phase = "practice"; // 이제부터 AI가 판정해요
    }
  }, 1000);
}

// 계속 반복: 웹캠 화면 갱신 → (따라 하는 중이면) AI 예측
async function loop() {
  try {
    if (webcam !== null) {
      webcam.update();
      if (phase === "practice") {
        const predictions = await model.predict(webcam.canvas);
        if (phase === "practice") checkPrediction(predictions);
      }
    }
  } catch (error) {
    console.error(error); // 한 번 오류가 나도 반복은 계속돼요
  }
  window.requestAnimationFrame(loop);
}

// AI 예측 결과로 판정하기
function checkPrediction(predictions) {
  const sign = currentDay.signs[signIndex];

  // 1) 흔들림 줄이기: 이전 값 60% + 새 값 40%를 섞어요
  for (const prediction of predictions) {
    const name = prediction.className;
    const before = smoothRates[name] === undefined ? prediction.probability : smoothRates[name];
    smoothRates[name] = before * 0.6 + prediction.probability * 0.4;
  }

  // 2) 목표 수어의 일치율, 그리고 목표 말고 가장 높은 수어 찾기
  const targetRate = smoothRates[sign.label] || 0;
  let otherName = "";
  let otherRate = 0;
  for (const name in smoothRates) {
    if (name !== sign.label && smoothRates[name] > otherRate) {
      otherName = name;
      otherRate = smoothRates[name];
    }
  }

  // 최고 일치율 기록
  if (targetRate > results[signIndex].best) results[signIndex].best = targetRate;

  updateMatch(targetRate);
  updateOtherList(sign.label);

  // 3) 판정
  if (targetRate >= PASS_RATE) {
    // 80% 이상 → 잠깐 유지하면 성공
    if (holdStart === 0) holdStart = performance.now();
    setFeedback("great", "거의 다 됐어요!", "그대로 잠깐만 멈춰 주세요");
    if (performance.now() - holdStart >= HOLD_TIME) onSuccess();
  } else {
    holdStart = 0;
    const isSimilar = targetRate >= 0.2 && otherRate - targetRate <= CLOSE_GAP;

    if (targetRate >= NEAR_RATE || isSimilar) {
      let sub = "손 모양을 조금만 더 정확하게 맞춰 보세요";
      if (otherRate > targetRate && allSignLabels().includes(otherName)) {
        sub = `지금은 '${otherName}'와(과) 비슷해 보여요`;
      }
      setFeedback("near", "조금만 더!", sub);
    } else {
      setFeedback("low", "좀 더 노력해보세요", "그림과 손가락 모양, 손 방향을 다시 비교해 보세요");
    }
  }
}

// 일치율 막대 표시
function updateMatch(rate) {
  $("matchPercent").textContent = toPercent(rate);
  const fill = $("matchFill");
  fill.style.width = toPercent(rate);
  fill.classList.toggle("great", rate >= PASS_RATE);
  fill.classList.toggle("near", rate >= NEAR_RATE && rate < PASS_RATE);
}

// 'AI가 본 손 모양 전체 보기' 목록
function updateOtherList(targetLabel) {
  const list = $("otherList");
  let html = "";
  for (const name in smoothRates) {
    const rate = smoothRates[name];
    html += `
      <div class="other-row ${name === targetLabel ? "target" : ""}">
        <span>${name}</span>
        <div class="bar"><div class="bar-fill" style="width:${toPercent(rate)}"></div></div>
        <em>${toPercent(rate)}</em>
      </div>`;
  }
  list.innerHTML = html;
}

// 피드백 문구 바꾸기 (같은 문구면 다시 그리지 않아요)
function setFeedback(type, title, sub) {
  const box = $("feedback");
  if (box.dataset.type === type && $("feedbackTitle").textContent === title && $("feedbackSub").textContent === sub) return;
  box.dataset.type = type;
  $("feedbackTitle").textContent = title;
  $("feedbackSub").textContent = sub;
}

// 성공!
function onSuccess() {
  phase = "success";
  const sign = currentDay.signs[signIndex];

  results[signIndex].passed = true;
  markPassed(currentDay.day, sign.label);
  updateLessonProgress();

  setFeedback("great", "참 잘했어요", `'${sign.name}' 성공! 다음 수어로 넘어가요`);
  $("stampOverlay").classList.remove("hidden");

  clearTimeout(nextTimer);
  nextTimer = setTimeout(goNext, 1800);
}

// 다음 수어로 (성공하지 않아도 넘어갈 수 있지만, 진행률에는 반영되지 않아요)
function goNext() {
  clearTimeout(nextTimer);
  clearInterval(countdownTimer);
  $("countdownOverlay").classList.add("hidden");

  signIndex++;
  if (signIndex >= currentDay.signs.length) {
    showResult();
    return;
  }
  showSign();
  startCountdown();
}

// 학습 멈추기 (타이머 정리)
function stopLesson() {
  phase = "stop";
  clearTimeout(nextTimer);
  clearInterval(countdownTimer);
  $("countdownOverlay").classList.add("hidden");
  stopCamera();
}


/* ========== 8. 결과 화면 ========== */

function showResult() {
  stopLesson();

  let passedCount = 0;
  for (const result of results) {
    if (result.passed) passedCount++;
  }
  const total = currentDay.signs.length;
  const rate = passedCount / total;

  $("resultDay").textContent = `DAY ${currentDay.day} · ${currentDay.title}`;
  if (passedCount === total) {
    $("resultTitle").textContent = "모두 성공했어요! 🎉";
    $("resultDesc").textContent = "참 잘했어요. 이 DAY는 완료로 표시돼요.";
  } else {
    $("resultTitle").textContent = `${total}개 중 ${passedCount}개 성공`;
    $("resultDesc").textContent = "일치율 80%를 넘긴 수어만 진행률에 들어가요. 다시 도전해 볼까요?";
  }

  $("resultPercent").textContent = toPercent(rate);
  $("scoreCircle").style.setProperty("--p", Math.round(rate * 100));

  // 수어별 결과 목록
  let html = "";
  for (let i = 0; i < total; i++) {
    const sign = currentDay.signs[i];
    const result = results[i];
    const badge = result.passed
      ? '<span class="r-badge ok">✓ 성공</span>'
      : '<span class="r-badge no">다시 도전</span>';
    html += `
      <li>
        <img src="${sign.image}" alt="">
        <div>
          <div class="r-name">${sign.name}${sign.sub ? " <small>" + sign.sub + "</small>" : ""}</div>
          <div class="r-best">최고 일치율 ${toPercent(result.best)}</div>
        </div>
        ${badge}
      </li>`;
  }
  $("resultList").innerHTML = html;

  // DAY별 팁
  if (currentDay.tip) {
    $("resultTip").textContent = currentDay.tip;
    $("resultTip").classList.remove("hidden");
  } else {
    $("resultTip").classList.add("hidden");
  }

  // 다음 DAY 버튼: 다음 DAY가 열려 있을 때만
  const nextDay = DAYS[currentDay.day]; // 배열은 0부터라서 day 번호 = 다음 DAY의 위치
  $("nextDayButton").classList.toggle("hidden", !(nextDay && nextDay.open));

  showScreen("screen-result");
}


/* ========== 9. 버튼 이벤트 연결 ========== */

// 첫 화면 → DAY 목록
$("startButton").addEventListener("click", function () {
  renderDays();
  showScreen("screen-days");
});

// 로고 → 첫 화면
$("logoButton").addEventListener("click", function () {
  stopLesson();
  showScreen("screen-home");
});

// 학습 화면 → DAY 목록
$("backButton").addEventListener("click", function () {
  stopLesson();
  renderDays();
  showScreen("screen-days");
});

// 다음 버튼 (실패해도 넘어갈 수 있어요)
$("nextButton").addEventListener("click", function () {
  if (phase === "loading") return;
  goNext();
});

// 종료 버튼 → 지금까지 결과 보기
$("quitButton").addEventListener("click", function () {
  if (phase === "loading") stopLesson();
  showResult();
});

// 오류가 났을 때 다시 시도
$("retryButton").addEventListener("click", async function () {
  phase = "loading";
  const ready = await setupAI();
  if (ready && phase === "loading") startCountdown();
  else if (phase === "stop") stopCamera();
});

// 결과 화면 버튼들
$("retryLessonButton").addEventListener("click", function () {
  startDay(currentDay.day);
});
$("toDaysButton").addEventListener("click", function () {
  renderDays();
  showScreen("screen-days");
});
$("nextDayButton").addEventListener("click", function () {
  startDay(currentDay.day + 1);
});