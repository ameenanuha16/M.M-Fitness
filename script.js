
import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  doc, getDoc, setDoc
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const $ = id => document.getElementById(id);
let currentUser = null;
let isRegisterMode = false;
let memberProfile = {};
let waterGlasses = 0;
let tasks = [];

const intro = $("introScreen");
const authScreen = $("authScreen");
const onboarding = $("onboardingScreen");
const appScreen = $("appScreen");

function showOnly(screen) {
  [intro, authScreen, onboarding, appScreen].forEach(item => item.classList.add("hidden"));
  screen.classList.remove("hidden");
}

function showMessage(id, message, isError = false) {
  const element = $(id);
  if (!element) return;
  element.textContent = message;
  element.style.color = isError ? "#ff9b9b" : "#a9eaff";
}

function setAuthMode(register) {
  isRegisterMode = register;
  $("authTitle").textContent = register ? "Create your account." : "Welcome back.";
  $("authSubtitle").textContent = register
    ? "Your fitness journey begins with one step."
    : "Sign in to continue your journey.";
  $("authNameGroup").classList.toggle("hidden", !register);
  $("authName").required = register;
  $("authSubmit").innerHTML = register
    ? 'Create account <span>→</span>'
    : 'Sign in <span>→</span>';
  $("authSwitchText").innerHTML = register
    ? 'Already a member? <button type="button" class="text-btn" id="authToggleBtn">Sign in</button>'
    : 'New to M.M FITNESS? <button type="button" class="text-btn" id="authToggleBtn">Create account</button>';
  $("authToggleBtn").addEventListener("click", () => setAuthMode(!isRegisterMode));
  showMessage("authMessage", "");
}

function getInitials(name) {
  return (name || "M").trim().charAt(0).toUpperCase();
}

function showApp() {
  showOnly(appScreen);
  const name = memberProfile.name || currentUser?.displayName || "Member";
  const initial = getInitials(name);
  $("sidebarUserName").textContent = name;
  $("sidebarAvatar").textContent = initial;
  $("topbarAvatar").textContent = initial;
  $("profileAvatar").textContent = initial;
  $("topbarTitle").textContent = "Dashboard";
  $("welcomeName").textContent = name.split(" ")[0];
  $("dashboardGoal").textContent = memberProfile.goal || "General fitness";
  $("profileDisplayName").textContent = name;
  $("profileDisplayEmail").textContent = currentUser?.email || "";
  $("sidebarUserSpace").textContent = memberProfile.space || "Fitness member";
  renderProfile();
  updateWater();
  updateBMIOnDashboard();
  showSection("dashboard");
}

function showSection(sectionName) {
  document.querySelectorAll(".content-section").forEach(section => section.classList.remove("active"));
  document.querySelectorAll(".nav-link").forEach(button => button.classList.remove("active"));
  const section = $("section-" + sectionName);
  if (section) section.classList.add("active");
  const nav = document.querySelector(`.nav-link[data-section="${sectionName}"]`);
  if (nav) nav.classList.add("active");
  const titles = {
    dashboard: "Dashboard", workouts: "Workouts", videos: "Exercise videos",
    timetable: "Timetable", nutrition: "Nutrition", water: "Water tracker",
    bmi: "BMI calculator", profile: "My profile"
  };
  $("topbarTitle").textContent = titles[sectionName] || "M.M FITNESS";
  $("sidebar").classList.remove("open");
}

async function loadMemberData(user) {
  try {
    const snapshot = await getDoc(doc(db, "users", user.uid));
    if (snapshot.exists()) {
      const data = snapshot.data();
      memberProfile = data.profile || {};
      waterGlasses = Number(data.waterGlasses || 0);
      const today = new Date().toDateString();
      if (data.waterDate !== today) waterGlasses = 0;
      tasks = Array.isArray(data.tasks) ? data.tasks : [];
      return true;
    }
    memberProfile = {};
    waterGlasses = 0;
    tasks = [];
    return false;
  } catch (error) {
    console.error("Could not load member data:", error);
    showMessage("onboardingMessage", "Could not load your profile. Check your internet and Firestore rules.", true);
    return false;
  }
}

async function saveMemberData() {
  if (!currentUser) return;
  try {
    await setDoc(doc(db, "users", currentUser.uid), {
      profile: memberProfile,
      waterGlasses,
      waterDate: new Date().toDateString(),
      tasks,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    console.error("Save error:", error);
    alert("Your changes could not be saved. Check your internet connection and Firestore rules.");
  }
}

$("introStartBtn").addEventListener("click", () => {
  showOnly(authScreen);
  setAuthMode(false);
});

$("authToggleBtn").addEventListener("click", () => setAuthMode(true));

$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const name = $("authName").value.trim();
  const button = $("authSubmit");
  button.disabled = true;
  showMessage("authMessage", "Please wait...");

  try {
    if (isRegisterMode) {
      if (!name) throw new Error("Please enter your name.");
      await createUserWithEmailAndPassword(auth, email, password);
      memberProfile = { name };
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (error) {
    showMessage("authMessage", error.message, true);
  } finally {
    button.disabled = false;
  }
});

$("onboardingForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return;
  const selectedSpace = document.querySelector('input[name="fitnessSpace"]:checked');
  memberProfile = {
    name: $("profileName").value.trim(),
    age: Number($("profileAge").value),
    height: Number($("profileHeight").value) || 0,
    weight: Number($("profileWeight").value) || 0,
    goal: $("fitnessGoal").value,
    level: $("fitnessLevel").value,
    equipment: $("equipment").value,
    activity: $("activityLevel").value,
    training: $("trainingPreference").value,
    diet: $("dietPreference").value,
    allergies: $("foodAllergies").value.trim(),
    space: selectedSpace?.value || "Women"
  };
  showMessage("onboardingMessage", "Saving your fitness profile...");
  await saveMemberData();
  showApp();
  renderTasks();
});

function renderProfile() {
  const fields = [
    ["Age", memberProfile.age ? `${memberProfile.age} years` : "Not added"],
    ["Height", memberProfile.height ? `${memberProfile.height} cm` : "Not added"],
    ["Weight", memberProfile.weight ? `${memberProfile.weight} kg` : "Not added"],
    ["Goal", memberProfile.goal || "Not added"],
    ["Experience", memberProfile.level || "Not added"],
    ["Equipment", memberProfile.equipment || "Not added"],
    ["Workout preference", memberProfile.training || "Not added"],
    ["Food preference", memberProfile.diet || "Not added"]
  ];
  $("profileDetails").innerHTML = fields.map(([label, value]) =>
    `<div><span>${label}</span><strong>${escapeHTML(value)}</strong></div>`
  ).join("");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

const exercises = [
  { name: "Bodyweight squats", level: "Beginner friendly", detail: "A lower-body movement. Keep your feet steady and move only through a comfortable range.", note: "Try 2 sets of 8 repetitions. Stop if you feel pain." },
  { name: "Wall push-ups", level: "Beginner friendly", detail: "A modified pushing movement. Keep your body aligned and your hands comfortably placed on a wall.", note: "Try 2 sets of 8 repetitions with controlled movement." },
  { name: "Glute bridges", level: "Beginner friendly", detail: "Lie on your back with knees bent and gently lift your hips while keeping your core engaged.", note: "Try 2 sets of 10 repetitions." },
  { name: "Bird dogs", level: "Beginner friendly", detail: "From hands and knees, extend the opposite arm and leg without twisting your torso.", note: "Try 2 sets of 6 repetitions per side." },
  { name: "Standing marches", level: "Low impact", detail: "March in place at a comfortable pace, keeping your posture upright.", note: "Try 2 rounds of 30 seconds." },
  { name: "Calf raises", level: "Beginner friendly", detail: "Hold a stable support if needed and slowly rise onto your toes, then lower with control.", note: "Try 2 sets of 12 repetitions." }
];

function renderExercises() {
  $("exerciseGrid").innerHTML = exercises.map((exercise, index) => `
    <article class="exercise-card">
      <div class="exercise-number">0${index + 1}</div>
      <p class="eyebrow">${exercise.level}</p>
      <h3>${exercise.name}</h3>
      <p>${exercise.detail}</p>
      <p><strong>Suggested note:</strong> ${exercise.note}</p>
    </article>
  `).join("");

  $("videoGrid").innerHTML = exercises.map((exercise, index) => `
    <article class="video-card">
      <div class="exercise-number">▷ 0${index + 1}</div>
      <h3>${exercise.name}</h3>
      <p>Find a demonstration and check correct form before trying this movement.</p>
      <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(exercise.name + " correct form beginner")}" target="_blank" rel="noopener noreferrer">Find an exercise video ↗</a>
    </article>
  `).join("");
}

function updateWater() {
  $("waterCount").textContent = waterGlasses;
  $("waterBigCount").textContent = waterGlasses;
  $("waterProgress").style.width = Math.min(waterGlasses / 8 * 100, 100) + "%";
}

$("addWaterBtn").addEventListener("click", async () => {
  waterGlasses++;
  updateWater();
  showMessage("waterMessage", "One glass added.");
  await saveMemberData();
});

$("removeWaterBtn").addEventListener("click", async () => {
  waterGlasses = Math.max(0, waterGlasses - 1);
  updateWater();
  showMessage("waterMessage", "Water count updated.");
  await saveMemberData();
});

function calculateBMI(height, weight) {
  if (!height || !weight || height <= 0 || weight <= 0) return null;
  return weight / ((height / 100) ** 2);
}

function updateBMIOnDashboard() {
  const bmi = calculateBMI(memberProfile.height, memberProfile.weight);
  $("dashboardBMI").textContent = bmi ? bmi.toFixed(1) : "--";
}

$("calculateBMI").addEventListener("click", () => {
  const height = Number($("bmiHeight").value);
  const weight = Number($("bmiWeight").value);
  const bmi = calculateBMI(height, weight);
  if (!bmi) {
    $("bmiResult").textContent = "Please enter a valid height and weight.";
    return;
  }
  let category = "outside the usual adult BMI range";
  if (bmi < 18.5) category = "below the usual adult BMI range";
  else if (bmi < 25) category = "within the usual adult BMI range";
  else if (bmi < 30) category = "above the usual adult BMI range";
  else category = "in the higher adult BMI range";
  $("bmiResult").textContent = `Your BMI is ${bmi.toFixed(1)} — ${category}. BMI is only a screening measure.`;
});

$("taskForm").addEventListener("submit", async event => {
  event.preventDefault();
  tasks.push({
    id: Date.now().toString(),
    name: $("taskName").value.trim(),
    time: $("taskTime").value,
    type: $("taskType").value
  });
  $("taskName").value = "";
  $("taskTime").value = "";
  renderTasks();
  await saveMemberData();
});

function renderTasks() {
  const list = $("taskList");
  if (!tasks.length) {
    list.innerHTML = '<p class="muted">Your timetable is empty. Add your first activity above.</p>';
    return;
  }
  list.innerHTML = [...tasks].sort((a,b) => a.time.localeCompare(b.time)).map(task => `
    <div class="task-item">
      <div><strong>${escapeHTML(task.name)}</strong><br><small>${escapeHTML(task.type)} · ${escapeHTML(task.time)}</small></div>
      <button class="delete-task" data-delete="${escapeHTML(task.id)}" aria-label="Delete activity">✕</button>
    </div>
  `).join("");
  list.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", async () => {
      tasks = tasks.filter(task => task.id !== button.dataset.delete);
      renderTasks();
      await saveMemberData();
    });
  });
}

document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => showSection(button.dataset.section));
});
document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => showSection(button.dataset.go));
});
$("menuToggle").addEventListener("click", () => $("sidebar").classList.toggle("open"));

$("logoutBtn").addEventListener("click", async () => {
  await signOut(auth);
});

$("editProfileBtn").addEventListener("click", () => {
  $("profileName").value = memberProfile.name || "";
  $("profileAge").value = memberProfile.age || "";
  $("profileHeight").value = memberProfile.height || "";
  $("profileWeight").value = memberProfile.weight || "";
  $("fitnessGoal").value = memberProfile.goal || "";
  $("fitnessLevel").value = memberProfile.level || "Beginner";
  $("equipment").value = memberProfile.equipment || "No equipment";
  $("activityLevel").value = memberProfile.activity || "Mostly sitting";
  $("trainingPreference").value = memberProfile.training || "At home";
  $("dietPreference").value = memberProfile.diet || "No preference";
  $("foodAllergies").value = memberProfile.allergies || "";
  const spaceRadio = document.querySelector(`input[name="fitnessSpace"][value="${memberProfile.space || "Women"}"]`);
  if (spaceRadio) spaceRadio.checked = true;
  showOnly(onboarding);
});

renderExercises();

onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  if (!user) {
    showOnly(intro);
    return;
  }

  const hasProfile = await loadMemberData(user);

  if (hasProfile && memberProfile.name) {
    showApp();
    renderTasks();
  } else {
    $("profileName").value = memberProfile.name || "";
    showOnly(onboarding);
  }
});
}
 
  }
  const hasProfile = await loadMemberData(user);
  if (!memberProfile.name && user.displayName) memberProfile.name = user.displayName;
  if (hasProfile && memberProfile.name) {
    showApp();
    renderTasks();
  } else {
    $("profileName").value = memberProfile.name || "";
    showOnly(onboarding);
  }
});

// Animated intro stays visible until the visitor presses the enter button.
