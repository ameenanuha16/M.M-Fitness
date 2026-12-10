
import { auth, db } from "./firebase-config.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

/* =========================================
   MAIN APP VARIABLES
========================================= */

const $ = id => document.getElementById(id);

let currentUser = null;
let profile = {};
let workoutTotal = 0;
let waterTotal = 0;
let selectedWorkout = null;
let todayKey = new Date().toISOString().slice(0, 10);

const workouts = [
  { name: "Full Body Starter", category: "Strength", level: "Beginner", duration: "20 min", description: "A gentle full-body routine to build a strong foundation." },
  { name: "Upper Body Strength", category: "Strength", level: "Intermediate", duration: "30 min", description: "Build strength in your arms, shoulders and upper body." },
  { name: "Lower Body Power", category: "Strength", level: "Intermediate", duration: "30 min", description: "Train your legs and glutes with a focused routine." },
  { name: "Cardio Boost", category: "Cardio", level: "Beginner", duration: "15 min", description: "A simple cardio session to get your body moving." },
  { name: "Core & Abs", category: "Strength", level: "Advanced", duration: "25 min", description: "A challenging core-focused workout." },
  { name: "Stretch & Restore", category: "Flexibility", level: "Beginner", duration: "15 min", description: "Relax and improve your flexibility." },
  { name: "Endurance Builder", category: "Cardio", level: "Advanced", duration: "35 min", description: "Build stamina with a progressive cardio session." },
  { name: "Mobility Flow", category: "Flexibility", level: "Intermediate", duration: "20 min", description: "Improve your range of motion and mobility." }
];

/* =========================================
   HELPER FUNCTIONS
========================================= */

function message(id, text, isError = false) {
  const el = $(id);

  if (el) {
    el.textContent = text;
    el.style.color = isError ? "#ff9aab" : "#8de4ff";
  }
}

function showScreen(id) {
  ["intro", "authScreen", "onboardingScreen", "appScreen"].forEach(screen => {
    const element = $(screen);
    if (element) element.hidden = screen !== id;
  });
}

function showView(name) {
  document.querySelectorAll(".content-view").forEach(view => {
    view.hidden = true;
  });

  document.querySelectorAll(".nav-link").forEach(link => {
    link.classList.toggle("active", link.dataset.view === name);
  });

  const view = $(name + "View");
  if (view) view.hidden = false;

  if ($("pageTitle")) {
    $("pageTitle").textContent =
      name.charAt(0).toUpperCase() + name.slice(1);
  }

  $("sidebar")?.classList.remove("open");
}

/* =========================================
   3D INTRO PARTICLES
========================================= */

const introCanvas = $("introCanvas");
const introCtx = introCanvas?.getContext("2d");

let introWidth = 0;
let introHeight = 0;
let introParticles = [];
let introPointer = {
  x: -1000,
  y: -1000,
  active: false
};
let introRipples = [];

function resizeIntro() {
  if (!introCanvas || !introCtx) return;

  const rect = introCanvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  introWidth = rect.width;
  introHeight = rect.height;

  introCanvas.width = introWidth * dpr;
  introCanvas.height = introHeight * dpr;

  introCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const count = Math.min(
    150,
    Math.floor(introWidth * introHeight / 6500)
  );

  introParticles = Array.from({ length: count }, () => ({
    x: Math.random() * introWidth,
    y: Math.random() * introHeight,
    z: Math.random() * 900 + 100,
    size: Math.random() * 2 + 0.5,
    speed: Math.random() * 0.45 + 0.12,
    vx: 0,
    vy: 0
  }));
}

function drawIntro() {
  if (!introCanvas || !introCtx) return;

  if ($("intro")?.hidden) {
    requestAnimationFrame(drawIntro);
    return;
  }

  introCtx.clearRect(0, 0, introWidth, introHeight);

  const centerX = introWidth / 2;
  const centerY = introHeight / 2;

  introParticles.forEach(p => {
    const depth = 500 / (p.z + 150);

    let x = centerX + (p.x - centerX) * depth;
    let y = centerY + (p.y - centerY) * depth;

    const dx = x - introPointer.x;
    const dy = y - introPointer.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (introPointer.active && distance < 150 && distance > 0) {
      const force = (150 - distance) / 150;

      p.vx += (dx / distance) * force * 1.2;
      p.vy += (dy / distance) * force * 1.2;
    }

    p.x += p.vx;
    p.y += p.vy;

    p.vx *= 0.94;
    p.vy *= 0.94;

    p.z -= p.speed;

    if (p.z < 80) {
      p.z = 1000;
      p.x = Math.random() * introWidth;
      p.y = Math.random() * introHeight;
    }

    const updatedDepth = 500 / (p.z + 150);

    x = centerX + (p.x - centerX) * updatedDepth;
    y = centerY + (p.y - centerY) * updatedDepth;

    const radius = Math.max(0.5, p.size * updatedDepth * 2);

    introCtx.beginPath();
    introCtx.arc(x, y, radius, 0, Math.PI * 2);

    introCtx.fillStyle =
      `rgba(141,228,255,${Math.min(0.8, updatedDepth)})`;

    introCtx.shadowBlur = 12;
    introCtx.shadowColor = "#54cfff";
    introCtx.fill();
    introCtx.shadowBlur = 0;
  });

  introRipples = introRipples.filter(r => r.radius < 220);

  introRipples.forEach(r => {
    r.radius += 4;
    r.opacity *= 0.96;

    introCtx.beginPath();
    introCtx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);

    introCtx.strokeStyle =
      `rgba(141,228,255,${r.opacity})`;

    introCtx.lineWidth = 1.5;
    introCtx.stroke();
  });

  requestAnimationFrame(drawIntro);
}

function moveIntroPointer(x, y) {
  introPointer.x = x;
  introPointer.y = y;
  introPointer.active = true;

  const content = document.querySelector(".intro-content");

  if (content && introWidth && introHeight) {
    const rotateY = ((x - introWidth / 2) / introWidth) * 8;
    const rotateX = -((y - introHeight / 2) / introHeight) * 8;

    content.style.transform =
      `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
  }
}

if (introCanvas) {
  introCanvas.addEventListener("pointermove", e => {
    const rect = introCanvas.getBoundingClientRect();

    moveIntroPointer(
      e.clientX - rect.left,
      e.clientY - rect.top
    );
  });

  introCanvas.addEventListener("pointerdown", e => {
    const rect = introCanvas.getBoundingClientRect();

    introRipples.push({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      radius: 5,
      opacity: 0.8
    });
  });

  introCanvas.addEventListener("pointerleave", () => {
    introPointer.active = false;

    const content = document.querySelector(".intro-content");
    if (content) content.style.transform = "";
  });

  window.addEventListener("resize", resizeIntro);

  resizeIntro();
  requestAnimationFrame(drawIntro);
}

/* =========================================
   INTRO LOADING ANIMATION
========================================= */

function makeParticles() {
  const area = $("particles");
  if (!area) return;

  area.innerHTML = "";

  for (let i = 0; i < 45; i++) {
    const p = document.createElement("span");

    p.className = "particle";
    p.style.left = Math.random() * 100 + "%";
    p.style.top = Math.random() * 100 + "%";
    p.style.animationDelay = Math.random() * 8 + "s";
    p.style.animationDuration = (6 + Math.random() * 8) + "s";

    area.appendChild(p);
  }
}

function startIntro() {
  let progress = 0;

  const bar = $("loaderProgress");
  const text = $("loadingText");
  const enterButton = $("enterApp");

  if (!bar || !text || !enterButton) return;

  enterButton.hidden = true;
  bar.style.width = "0%";

  const timer = setInterval(() => {
    progress = Math.min(progress + 2, 100);

    bar.style.width = progress + "%";

    if (progress >= 100) {
      clearInterval(timer);

      text.textContent = "YOUR EXPERIENCE IS READY";
      enterButton.hidden = false;
      enterButton.classList.add("intro-enter");
    }
  }, 75);
}

/* =========================================
   ENTER APP
========================================= */

$("enterApp")?.addEventListener("click", () => {
  if (currentUser) {
    openUserApp();
  } else {
    showScreen("authScreen");
  }
});

/* =========================================
   LOGIN AND SIGNUP TABS
========================================= */

$("loginTab")?.addEventListener("click", () => {
  $("loginForm").hidden = false;
  $("signupForm").hidden = true;

  $("loginTab").classList.add("active");
  $("signupTab").classList.remove("active");
});

$("signupTab")?.addEventListener("click", () => {
  $("loginForm").hidden = true;
  $("signupForm").hidden = false;

  $("signupTab").classList.add("active");
  $("loginTab").classList.remove("active");
});

/* =========================================
   SIGNUP
========================================= */

$("signupForm")?.addEventListener("submit", async e => {
  e.preventDefault();

  message("signupMessage", "Creating your account...");

  try {
    const name = $("signupName").value.trim();
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;

    const result = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    currentUser = result.user;

    profile = {
      name,
      email,
      createdAt: serverTimestamp(),
      workoutTotal: 0,
      waterTotal: 0,
      waterDate: todayKey
    };

    await setDoc(doc(db, "users", currentUser.uid), profile);

    showScreen("onboardingScreen");
    $("onboardingName").value = name;

  } catch (error) {
    message("signupMessage", error.message, true);
  }
});

/* =========================================
   LOGIN
========================================= */

$("loginForm")?.addEventListener("submit", async e => {
  e.preventDefault();

  message("loginMessage", "Signing in...");

  try {
    await signInWithEmailAndPassword(
      auth,
      $("loginEmail").value.trim(),
      $("loginPassword").value
    );

  } catch (error) {
    message("loginMessage", error.message, true);
  }
});

/* =========================================
   ONBOARDING GENDER SELECTION
========================================= */

document.querySelectorAll(".choice-card").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".choice-card").forEach(card => {
      card.classList.remove("selected");
    });

    button.classList.add("selected");

    if ($("selectedGender")) {
      $("selectedGender").value = button.dataset.gender;
    }
  });
});

/* =========================================
   SAVE ONBOARDING
========================================= */

$("onboardingForm")?.addEventListener("submit", async e => {
  e.preventDefault();

  if (!$("selectedGender").value) {
    message(
      "onboardingMessage",
      "Please choose Women or Men.",
      true
    );
    return;
  }

  const data = {
    ...profile,
    name: $("onboardingName").value.trim(),
    age: Number($("userAge").value),
    height: Number($("userHeight").value),
    weight: Number($("userWeight").value),
    gender: $("selectedGender").value,
    level: $("fitnessLevel").value,
    goal: $("fitnessGoal").value,
    equipment: $("equipment").value,
    onboardingComplete: true,
    workoutTotal: 0,
    waterTotal: 0,
    waterDate: todayKey
  };

  try {
    await setDoc(
      doc(db, "users", currentUser.uid),
      data,
      { merge: true }
    );

    profile = data;
    openUserApp();

  } catch (error) {
    message("onboardingMessage", error.message, true);
  }
});

/* =========================================
   OPEN USER DASHBOARD
========================================= */

async function openUserApp() {
  if (!currentUser) return;

  try {
    const snap = await getDoc(doc(db, "users", currentUser.uid));

    profile = snap.exists() ? snap.data() : {};

    if (!profile.onboardingComplete) {
      showScreen("onboardingScreen");
      return;
    }

    workoutTotal = profile.workoutTotal || 0;

    waterTotal =
      profile.waterDate === todayKey
        ? (profile.waterTotal || 0)
        : 0;

    if (profile.waterDate !== todayKey) {
      await updateDoc(
        doc(db, "users", currentUser.uid),
        {
          waterTotal: 0,
          waterDate: todayKey
        }
      );
    }

    updateDashboard();
    renderWorkouts();
    fillProfile();

    showScreen("appScreen");
    showView("dashboard");

  } catch (error) {
    alert("Could not load your profile: " + error.message);
  }
}

/* =========================================
   DASHBOARD
========================================= */

function updateDashboard() {
  const name = profile.name || "Champion";
  const initial = name.charAt(0).toUpperCase();

  $("welcomeName").textContent = name;
  $("sidebarUserName").textContent = name;
  $("sidebarUserGoal").textContent = profile.goal || "Your journey";

  $("sidebarAvatar").textContent = initial;
  $("topbarAvatar").textContent = initial;
  $("profileAvatar").textContent = initial;

  $("workoutCount").textContent = workoutTotal;
  $("progressWorkoutCount").textContent = workoutTotal;

  $("dashboardLevel").textContent = profile.level || "--";

  $("dashboardWater").textContent = waterTotal + " ml";
  $("trackerWaterAmount").textContent = waterTotal + " ml";
  $("waterAmount").textContent = waterTotal;

  const waterProgress = Math.min(100, waterTotal / 2000 * 100);

  $("waterProgress").style.width = waterProgress + "%";
  $("trackerWaterProgress").style.width = waterProgress + "%";

  const bmi = profile.height && profile.weight
    ? profile.weight / ((profile.height / 100) ** 2)
    : null;

  $("dashboardBMI").textContent = bmi ? bmi.toFixed(1) : "--";
  $("progressBMI").textContent = bmi ? bmi.toFixed(1) : "--";

  $("progressWeight").textContent =
    profile.weight ? profile.weight + " kg" : "--";

  $("bmiStatus").textContent =
    bmi ? bmiCategory(bmi) : "Add your details";

  if ($("todayDate")) {
    $("todayDate").textContent = new Date().toLocaleDateString();
  }
}

/* =========================================
   WORKOUT LIBRARY
========================================= */

function renderWorkouts() {
  const category = $("workoutCategory").value;
  const level = $("workoutDifficulty").value;

  const list = workouts.filter(workout =>
    (category === "All" || workout.category === category) &&
    (level === "All" || workout.level === level)
  );

  $("workoutLibrary").innerHTML = "";

  list.forEach(workout => {
    const card = document.createElement("article");
    card.className = "workout-card";

    const title = document.createElement("h3");
    title.textContent = workout.name;

    const desc = document.createElement("p");
    desc.textContent = workout.description;

    const meta = document.createElement("p");
    meta.textContent =
      workout.category + " · " +
      workout.level + " · " +
      workout.duration;

    const button = document.createElement("button");
    button.className = "primary-btn";
    button.textContent = "View workout";

    button.addEventListener("click", () => {
      selectWorkout(workout);
    });

    card.append(title, desc, meta, button);
    $("workoutLibrary").appendChild(card);
  });
}

function selectWorkout(workout) {
  selectedWorkout = workout;

  $("activeWorkout").hidden = false;
  $("activeWorkoutTitle").textContent = workout.name;

  $("activeWorkoutDetails").textContent =
    workout.description +
    " Duration: " + workout.duration +
    ". Follow a pace that feels comfortable and stop if you feel pain.";

  $("activeWorkout").scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

$("workoutCategory")?.addEventListener("change", renderWorkouts);
$("workoutDifficulty")?.addEventListener("change", renderWorkouts);

$("closeWorkout")?.addEventListener("click", () => {
  $("activeWorkout").hidden = true;
});

/* =========================================
   COMPLETE WORKOUT
========================================= */

$("completeWorkoutBtn")?.addEventListener("click", async () => {
  if (!selectedWorkout || !currentUser) return;

  workoutTotal++;

  const history = profile.workoutHistory || [];

  history.unshift({
    name: selectedWorkout.name,
    date: new Date().toLocaleDateString()
  });

  profile.workoutHistory = history;
  profile.workoutTotal = workoutTotal;

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid),
      {
        workoutTotal,
        workoutHistory: history
      }
    );

    $("workoutHistory").innerHTML = "";

    history.forEach(item => {
      const p = document.createElement("p");
      p.textContent = item.date + " — " + item.name;
      $("workoutHistory").appendChild(p);
    });

    $("todayWorkoutList").textContent =
      "Completed: " + selectedWorkout.name;

    updateDashboard();

    $("activeWorkout").hidden = true;

    alert("Workout completed. Great work!");

  } catch (error) {
    workoutTotal--;
    alert(error.message);
  }
});

/* =========================================
   WATER TRACKER
========================================= */

async function addWater(amount) {
  if (!currentUser) return;

  waterTotal += amount;

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid),
      {
        waterTotal,
        waterDate: todayKey
      }
    );

    updateDashboard();

  } catch (error) {
    waterTotal -= amount;
    alert(error.message);
  }
}

document.querySelectorAll(".water-add-btn").forEach(button => {
  button.addEventListener("click", () => {
    addWater(Number(button.dataset.water));
  });
});

$("quickWaterBtn")?.addEventListener("click", () => {
  addWater(250);
});

$("resetWaterBtn")?.addEventListener("click", async () => {
  if (!currentUser) return;

  waterTotal = 0;

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid),
      {
        waterTotal: 0,
        waterDate: todayKey
      }
    );

    updateDashboard();

  } catch (error) {
    alert(error.message);
  }
});

/* =========================================
   BMI CALCULATOR
========================================= */

function bmiCategory(bmi) {
  if (bmi < 18.5) return "Below the usual adult range";
  if (bmi < 25) return "Within the usual adult range";
  if (bmi < 30) return "Above the usual adult range";

  return "High BMI range";
}

$("bmiForm")?.addEventListener("submit", async e => {
  e.preventDefault();

  const height = Number($("bmiHeight").value);
  const weight = Number($("bmiWeight").value);

  if (height <= 0 || weight <= 0 || !currentUser) return;

  const bmi = weight / ((height / 100) ** 2);

  $("bmiResult").textContent = bmi.toFixed(1);
  $("bmiCategory").textContent = bmiCategory(bmi);

  $("bmiDescription").textContent =
    "BMI is a screening measure, not a diagnosis. It does not account for every aspect of health or body composition.";

  profile.height = height;
  profile.weight = weight;

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid),
      { height, weight }
    );

    updateDashboard();

  } catch (error) {
    alert(error.message);
  }
});

/* =========================================
   PERIOD TRACKER
========================================= */

$("cycleForm")?.addEventListener("submit", async e => {
  e.preventDefault();

  const start = $("periodStart").value;
  const end = $("periodEnd").value;
  const length = Number($("cycleLength").value);

  if (!start || !end || !length || !currentUser) return;

  if (end < start) {
    $("cycleStatus").textContent =
      "End date must be after start date.";
    return;
  }

  const next = new Date(start + "T12:00:00");
  next.setDate(next.getDate() + length);

  const cycle = {
    start,
    end,
    length,
    nextDate: next.toISOString().slice(0, 10)
  };

  profile.cycle = cycle;

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid),
      { cycle }
    );

    $("cycleStatus").textContent =
      "Your cycle details have been saved.";

    $("cycleNextDate").textContent =
      "Estimated next period: " + cycle.nextDate;

    $("cycleHistory").textContent =
      "Last recorded period: " + start + " to " + end;

  } catch (error) {
    alert(error.message);
  }
});

/* =========================================
   PROFILE
========================================= */

function fillProfile() {
  $("profileDisplayName").textContent = profile.name || "";
  $("profileDisplayEmail").textContent = currentUser?.email || "";

  $("profileName").value = profile.name || "";
  $("profileAge").value = profile.age || "";
  $("profileHeight").value = profile.height || "";
  $("profileWeight").value = profile.weight || "";
  $("profileGoal").value = profile.goal || "";
  $("profileLevel").value = profile.level || "";

  const history = profile.workoutHistory || [];

  $("workoutHistory").innerHTML = "";

  if (!history.length) {
    $("workoutHistory").textContent =
      "No workouts completed yet.";
  }

  history.forEach(item => {
    const p = document.createElement("p");
    p.textContent = item.date + " — " + item.name;
    $("workoutHistory").appendChild(p);
  });

  if (profile.cycle) {
    $("cycleStatus").textContent =
      "Your cycle details have been saved.";

    $("cycleNextDate").textContent =
      "Estimated next period: " + profile.cycle.nextDate;

    $("cycleHistory").textContent =
      "Last recorded period: " +
      profile.cycle.start + " to " + profile.cycle.end;
  }
}

$("profileForm")?.addEventListener("submit", async e => {
  e.preventDefault();

  if (!currentUser) return;

  const updates = {
    name: $("profileName").value.trim(),
    age: Number($("profileAge").value),
    height: Number($("profileHeight").value),
    weight: Number($("profileWeight").value),
    goal: $("profileGoal").value.trim(),
    level: $("profileLevel").value.trim()
  };

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid),
      updates
    );

    profile = { ...profile, ...updates };

    updateDashboard();
    fillProfile();

    message("profileMessage", "Profile saved successfully.");

  } catch (error) {
    message("profileMessage", error.message, true);
  }
});

/* =========================================
   FITNESS ASSISTANT
========================================= */

$("aiChatForm")?.addEventListener("submit", e => {
  e.preventDefault();

  const input = $("aiMessageInput");
  const question = input.value.trim();

  if (!question) return;

  addChat(question, "user");

  const q = question.toLowerCase();

  let answer =
    "Try to build a consistent routine, get enough rest, and choose activities that suit your current fitness level.";

  if (q.includes("water")) {
    answer =
      "Keep a water bottle nearby and drink regularly throughout the day. Your needs vary with activity, climate and health.";
  } else if (q.includes("beginner")) {
    answer =
      "Start with manageable sessions, focus on correct form, and allow recovery days between challenging workouts.";
  } else if (q.includes("weight") || q.includes("fat")) {
    answer =
      "Sustainable habits matter: balanced meals, enjoyable activity, sleep and consistency. Avoid crash diets.";
  } else if (q.includes("muscle")) {
    answer =
      "Progressive resistance training, adequate recovery and balanced nutrition support muscle development.";
  } else if (q.includes("pcos") || q.includes("pcod")) {
    answer =
      "Gentle movement and strength training may support general wellbeing. For PCOS/PCOD-specific advice, consult a qualified healthcare professional.";
  }

  setTimeout(() => addChat(answer, "bot"), 350);

  input.value = "";
});

function addChat(text, type) {
  const bubble = document.createElement("div");

  bubble.className =
    "chat-message" + (type === "user" ? " user" : "");

  bubble.textContent = text;

  $("aiChatMessages").appendChild(bubble);

  $("aiChatMessages").scrollTop =
    $("aiChatMessages").scrollHeight;
}

/* =========================================
   NAVIGATION
========================================= */

document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => {
    showView(button.dataset.view);
  });
});

$("menuToggle")?.addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

$("logoutBtn")?.addEventListener("click", async () => {
  await signOut(auth);
});

/* =========================================
   FIREBASE AUTH STATE
========================================= */

onAuthStateChanged(auth, async user => {
  currentUser = user;

  if (user) {
    try {
      const snap = await getDoc(doc(db, "users", user.uid));

      if (snap.exists()) {
        profile = snap.data();

        if (profile.onboardingComplete) {
          await openUserApp();
        } else {
          $("onboardingName").value = profile.name || "";
          showScreen("onboardingScreen");
        }

      } else {
        profile = {
          name: user.email.split("@")[0],
          email: user.email
        };

        await setDoc(
          doc(db, "users", user.uid),
          profile
        );

        $("onboardingName").value = profile.name;
        showScreen("onboardingScreen");
      }

    } catch (error) {
      console.error("Authentication loading error:", error);
      alert("Could not load your account: " + error.message);
    }

  } else {
    showScreen("intro");
  }
});

/* =========================================
   CUSTOM CURSOR
========================================= */

document.addEventListener("mousemove", e => {
  const dot = $("cursorDot");
  const ring = $("cursorRing");

  if (dot) {
    dot.style.left = e.clientX + "px";
    dot.style.top = e.clientY + "px";
  }

  if (ring) {
    ring.style.left = e.clientX + "px";
    ring.style.top = e.clientY + "px";
  }
});

/* =========================================
   START EVERYTHING
========================================= */

makeParticles();
startIntro();
