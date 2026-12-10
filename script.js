
import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

import { auth, db } from "./firebase-config.js";

/* =========================================
   M.M FITNESS — MAIN APPLICATION
========================================= */

const $ = (id) => document.getElementById(id);

let currentUser = null;
let profile = {};
let appData = {};
let isRegistering = false;
let activeWorkoutData = null;
let reminderTimer = null;
let lastReminderMinute = "";

function localDateKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const defaultData = {
  timetable: null,
  water: { date: localDateKey(), amount: 0, target: 2000 },
  workoutHistory: [],
  weightHistory: [],
  cycle: null,
  planCreated: false,
  reminders: {
    gym: false,
    meals: false,
    water: false,
    start: "07:00",
    end: "22:00",
    interval: 60
  }
};

function mergeDefaultData(saved = {}) {
  return {
    ...defaultData,
    ...saved,
    water: {
      ...defaultData.water,
      ...(saved.water || {})
    },
    reminders: {
      ...defaultData.reminders,
      ...(saved.reminders || {})
    },
    workoutHistory: saved.workoutHistory || [],
    weightHistory: saved.weightHistory || []
  };
}

/* =========================================
   GENERAL HELPERS
========================================= */

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

function setMessage(id, message, error = false) {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.style.color = error ? "#ff7e91" : "#70e0b0";
}

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function getTodayName() {
  return new Intl.DateTimeFormat("en", {
    weekday: "long"
  }).format(new Date());
}

function getTimeString() {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date());
}

function saveLocalData() {
  if (!currentUser) return;

  try {
    localStorage.setItem(
      `mmFitness_${currentUser.uid}`,
      JSON.stringify({ profile, appData })
    );
  } catch (error) {
    console.warn("Local storage unavailable:", error);
  }
}

async function saveCloudData() {
  if (!currentUser) return;

  try {
    await setDoc(
      doc(db, "users", currentUser.uid),
      {
        profile,
        appData,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    saveLocalData();
  } catch (error) {
    console.error("Firebase save error:", error);
    showToast("Could not sync your data. Check your connection.");
  }
}

/* =========================================
   SCREEN CONTROL
========================================= */

function showScreen(screenId) {
  [
    "introScreen",
    "authScreen",
    "onboardingScreen",
    "appScreen"
  ].forEach((id) => {
    $(id)?.classList.toggle("hidden", id !== screenId);
  });
}

function showAuth() {
  showScreen("authScreen");
}

function showApp() {
  showScreen("appScreen");

  updateFitnessSpace();
  navigateTo("dashboardSection");

  renderWorkouts();
  renderVideos();
  renderNutrition();
  renderTimetable();
  renderWater();
  renderProgress();
  fillProfileForm();
  updateCycleVisibility();
  startReminderChecker();
}

/* =========================================
   AUTHENTICATION
========================================= */

function setAuthMode(registering) {
  isRegistering = registering;

  if ($("authTitle")) {
    $("authTitle").textContent = registering
      ? "Create account"
      : "Sign in";
  }

  if ($("authSubtitle")) {
    $("authSubtitle").textContent = registering
      ? "Start your fitness journey."
      : "Continue your fitness journey.";
  }

  if ($("authSubmit")) {
    $("authSubmit").textContent = registering
      ? "Create Account"
      : "Sign In";
  }

  $("authName")?.classList.toggle("hidden", !registering);
  $("authNameLabel")?.classList.toggle("hidden", !registering);

  if ($("authName")) {
    $("authName").required = registering;
  }

  $("forgotPasswordBtn")?.classList.toggle("hidden", registering);

  if ($("authSwitchText")) {
    $("authSwitchText").textContent = registering
      ? "Already have an account?"
      : "Don't have an account?";
  }

  if ($("authToggleBtn")) {
    $("authToggleBtn").textContent = registering
      ? "Sign in"
      : "Create account";
  }

  setMessage("authMessage", "");
}

$("authToggleBtn")?.addEventListener("click", () => {
  setAuthMode(!isRegistering);
});

$("authForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const name = $("authName")?.value.trim() || "";

  const submitButton = $("authSubmit");
  submitButton.disabled = true;
  submitButton.textContent = "Please wait...";

  try {
    if (isRegistering) {
      if (!name) {
        throw new Error("Please enter your full name.");
      }

      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      await updateProfile(result.user, { displayName: name });

      currentUser = result.user;
      profile = { name };
      appData = mergeDefaultData();

      await saveCloudData();
      showScreen("onboardingScreen");
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (error) {
    setMessage("authMessage", friendlyAuthError(error), true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = isRegistering
      ? "Create Account"
      : "Sign In";
  }
});

function friendlyAuthError(error) {
  const messages = {
    "auth/email-already-in-use": "This email already has an account. Please sign in.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password": "Choose a stronger password with at least 6 characters.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/user-not-found": "No account was found with this email.",
    "auth/wrong-password": "The password is incorrect.",
    "auth/too-many-requests": "Too many attempts. Please try again later."
  };

  return messages[error.code] || error.message || "Something went wrong.";
}

$("forgotPasswordBtn")?.addEventListener("click", async () => {
  const email = $("authEmail").value.trim();

  if (!email) {
    setMessage("authMessage", "Enter your email address first.", true);
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    setMessage("authMessage", "Password reset email sent. Check your inbox.");
  } catch (error) {
    setMessage("authMessage", friendlyAuthError(error), true);
  }
});

$("logoutBtn")?.addEventListener("click", async () => {
  stopReminderChecker();
  await signOut(auth);
});

/* =========================================
   FIREBASE SESSION
========================================= */

onAuthStateChanged(auth, async (user) => {
  stopReminderChecker();
  currentUser = user;

  if (!user) {
    profile = {};
    appData = mergeDefaultData();
    setAuthMode(false);
    showAuth();
    return;
  }

  try {
    const userRef = doc(db, "users", user.uid);
    const snapshot = await getDoc(userRef);

    if (snapshot.exists()) {
      const cloudData = snapshot.data();
      profile = cloudData.profile || {};
      appData = mergeDefaultData(cloudData.appData || {});
    } else {
      profile = { name: user.displayName || "" };
      appData = mergeDefaultData();
    }

    // Recover saved browser data if the cloud profile is new.
    if (!snapshot.exists()) {
      try {
        const local = JSON.parse(
          localStorage.getItem(`mmFitness_${user.uid}`) || "null"
        );

        if (local) {
          profile = local.profile || profile;
          appData = mergeDefaultData(local.appData || local);
        }
      } catch (_) {}
    }

    if (appData.water.date !== localDateKey()) {
      appData.water.date = localDateKey();
      appData.water.amount = 0;
    }

    if (!profile.gender || !profile.goal) {
      if ($("profileName")) {
        $("profileName").value = profile.name || user.displayName || "";
      }

      showScreen("onboardingScreen");
    } else {
      showApp();
    }

    await saveCloudData();
  } catch (error) {
    console.error("Profile loading error:", error);
    showToast("Unable to load your profile. Please refresh.");
    showAuth();
  }
});

/* =========================================
   ONBOARDING
   HTML uses fitnessSpace radio buttons:
   women / men
========================================= */

document.querySelectorAll('input[name="fitnessSpace"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    const womenSelected = radio.value === "women" && radio.checked;
    $("womenWellnessSection")?.classList.toggle("hidden", !womenSelected);
  });
});

$("onboardingForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const data = new FormData(event.currentTarget);

  const selectedSpace = data.get("fitnessSpace");
  const createPlan = data.get("createPlan");

  if (!selectedSpace || !createPlan) {
    setMessage(
      "onboardingMessage",
      "Please select your fitness space and plan preference.",
      true
    );
    return;
  }

  const gender = selectedSpace === "women" ? "Women" : "Men";

  profile = {
    name: $("profileName").value.trim(),
    age: Number($("profileAge").value),
    height: Number($("profileHeight").value),
    weight: Number($("profileWeight").value),
    gender,
    goal: $("fitnessGoal").value,
    level: $("fitnessLevel").value,
    equipment: $("equipment").value,
    activity: $("activityLevel").value,
    trainingPreference: $("trainingPreference").value,
    diet: $("dietPreference").value,
    allergies: $("foodAllergies").value.trim(),
    womenWellness: gender === "Women"
      ? $("womenWellness").value
      : "No",
    womenCondition: gender === "Women"
      ? $("womenCondition").value
      : "None",
    cyclePreference: gender === "Women"
      ? $("cyclePreference").value
      : "No",
    createPlan,
    createdAt: new Date().toISOString()
  };

  if (currentUser && profile.name) {
    try {
      await updateProfile(currentUser, {
        displayName: profile.name
      });
    } catch (error) {
      console.warn("Display name update:", error);
    }
  }

  appData = mergeDefaultData(appData);
  appData.planCreated = createPlan === "yes";

  await saveCloudData();

  setMessage("onboardingMessage", "Your profile has been saved!");
  showApp();
});

/* =========================================
   NAVIGATION
========================================= */

function navigateTo(sectionId) {
  document.querySelectorAll(".content-section").forEach((section) => {
    const isActive = section.id === sectionId;

    // Both classes are supported by the supplied HTML and CSS.
    section.classList.toggle("active", isActive);
    section.classList.toggle("active-section", isActive);
  });

  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle(
      "active",
      button.dataset.section === sectionId
    );
  });

  const activeButton = document.querySelector(
    `.nav-link[data-section="${sectionId}"]`
  );

  if ($("pageTitle")) {
    $("pageTitle").textContent = activeButton
      ? activeButton.textContent.trim()
      : "M.M FITNESS";
  }

  $("sidebar")?.classList.remove("open");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

document.querySelectorAll(".nav-link").forEach((button) => {
  button.addEventListener("click", () => {
    navigateTo(button.dataset.section);
  });
});

document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", () => {
    navigateTo(button.dataset.go);
  });
});

$("menuToggle")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});

/* =========================================
   PROFILE AND FITNESS SPACE
========================================= */

function updateFitnessSpace() {
  const name = profile.name || "Champion";
  const isWomen = profile.gender === "Women";

  if ($("sidebarUserName")) {
    $("sidebarUserName").textContent = name;
  }

  if ($("sidebarUserSpace")) {
    $("sidebarUserSpace").textContent =
      `${profile.gender || "Fitness"}'s Space`;
  }

  if ($("sidebarAvatar")) {
    $("sidebarAvatar").textContent = name.charAt(0).toUpperCase();
  }

  if ($("topbarAvatar")) {
    $("topbarAvatar").textContent = name.charAt(0).toUpperCase();
  }

  if ($("topbarUserName")) {
    $("topbarUserName").textContent = name;
  }

  if ($("welcomeName")) {
    $("welcomeName").textContent = name;
  }

  if ($("fitnessSpaceTitle")) {
    $("fitnessSpaceTitle").textContent = isWomen
      ? "Women's Fitness Space"
      : "Men's Fitness Space";
  }

  if ($("fitnessSpaceDescription")) {
    $("fitnessSpaceDescription").textContent = isWomen
      ? "Strength, movement and optional wellness education."
      : "Strength, performance and fitness at your pace.";
  }

  if ($("fitnessHeroTitle")) {
    $("fitnessHeroTitle").textContent = isWomen
      ? "Build strength and confidence at your pace."
      : "Build strength and performance at your pace.";
  }

  if ($("fitnessHeroDescription")) {
    $("fitnessHeroDescription").textContent =
      `Your current focus is ${profile.goal || "general fitness"}. Choose movement that feels suitable for you.`;
  }

  $("womenSpaceContent")?.classList.toggle("hidden", !isWomen);
  $("menSpaceContent")?.classList.toggle("hidden", isWomen);

  $("cycleNavLink")?.classList.toggle("hidden", !isWomen);
  $("cycleSection")?.classList.toggle("hidden", !isWomen);

  if ($("todayDate")) {
    $("todayDate").textContent = new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(new Date());
  }

  if ($("dashboardGoal")) {
    $("dashboardGoal").textContent = profile.goal || "General fitness";
  }

  if ($("dashboardLevel")) {
    $("dashboardLevel").textContent = profile.level || "Beginner";
  }
}

function updateCycleVisibility() {
  const visible = profile.gender === "Women";

  $("cycleNavLink")?.classList.toggle("hidden", !visible);
  $("cycleSection")?.classList.toggle("hidden", !visible);
}

function fillProfileForm() {
  if ($("editName")) $("editName").value = profile.name || "";
  if ($("editAge")) $("editAge").value = profile.age || "";
  if ($("editHeight")) $("editHeight").value = profile.height || "";
  if ($("editWeight")) $("editWeight").value = profile.weight || "";
  if ($("editGoal")) $("editGoal").value = profile.goal || "General fitness";
  if ($("editLevel")) $("editLevel").value = profile.level || "Beginner";
}

$("profileForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  profile.name = $("editName").value.trim();
  profile.age = Number($("editAge").value);
  profile.height = Number($("editHeight").value);
  profile.weight = Number($("editWeight").value);
  profile.goal = $("editGoal").value;
  profile.level = $("editLevel").value;

  if (currentUser) {
    try {
      await updateProfile(currentUser, {
        displayName: profile.name
      });
    } catch (_) {}
  }

  await saveCloudData();
  updateFitnessSpace();
  renderProgress();

  setMessage("profileMessage", "Your profile has been updated.");
});

/* =========================================
   EXERCISE LIBRARY
========================================= */

const exercises = [
  {
    name: "Bodyweight Squat",
    category: "strength",
    level: "Beginner",
    description: "Stand with feet shoulder-width apart. Bend your knees and hips, then return to standing.",
    sets: "3 sets × 10 repetitions",
    query: "bodyweight squat proper form demonstration"
  },
  {
    name: "Push-Up",
    category: "strength",
    level: "Beginner",
    description: "Keep your body in a straight line. Lower your chest with control and push back up.",
    sets: "3 sets × 8 repetitions",
    query: "beginner push up proper form demonstration"
  },
  {
    name: "Dumbbell Row",
    category: "strength",
    level: "Intermediate",
    description: "Support your body, pull the dumbbell towards your hip and lower it slowly.",
    sets: "3 sets × 10 repetitions",
    query: "dumbbell row proper form demonstration"
  },
  {
    name: "Glute Bridge",
    category: "strength",
    level: "Beginner",
    description: "Lie on your back, bend your knees and lift your hips gently while keeping your core steady.",
    sets: "3 sets × 12 repetitions",
    query: "glute bridge proper form demonstration"
  },
  {
    name: "Reverse Lunge",
    category: "strength",
    level: "Beginner",
    description: "Step one foot backwards, bend both knees comfortably and return to standing.",
    sets: "2 sets × 10 each side",
    query: "reverse lunge proper form demonstration"
  },
  {
    name: "Jumping Jacks",
    category: "cardio",
    level: "Beginner",
    description: "Jump your feet apart while raising your arms, then return to the starting position.",
    sets: "3 rounds × 30 seconds",
    query: "jumping jacks exercise demonstration"
  },
  {
    name: "March in Place",
    category: "cardio",
    level: "Beginner",
    description: "March comfortably, lifting alternate knees while swinging your arms naturally.",
    sets: "3 rounds × 45 seconds",
    query: "march in place exercise demonstration"
  },
  {
    name: "Mountain Climbers",
    category: "cardio",
    level: "Intermediate",
    description: "From a plank position, alternate bringing your knees towards your chest.",
    sets: "3 rounds × 20 seconds",
    query: "mountain climbers proper form demonstration"
  },
  {
    name: "Plank",
    category: "abs",
    level: "Beginner",
    description: "Support yourself on your forearms and toes. Keep your body aligned and breathe normally.",
    sets: "3 rounds × 20 seconds",
    query: "forearm plank proper form demonstration"
  },
  {
    name: "Dead Bug",
    category: "abs",
    level: "Beginner",
    description: "Lie on your back and slowly extend opposite arm and leg while keeping your back supported.",
    sets: "3 sets × 10 repetitions",
    query: "dead bug core exercise demonstration"
  },
  {
    name: "Bicycle Crunch",
    category: "abs",
    level: "Intermediate",
    description: "Lie on your back and alternate bringing opposite elbow and knee together without pulling your neck.",
    sets: "2 sets × 12 repetitions",
    query: "bicycle crunch proper form demonstration"
  },
  {
    name: "Cat Cow Stretch",
    category: "yoga",
    level: "Beginner",
    description: "On hands and knees, gently alternate arching and rounding your back with your breathing.",
    sets: "8 slow repetitions",
    query: "cat cow yoga stretch demonstration"
  },
  {
    name: "Child's Pose",
    category: "yoga",
    level: "Beginner",
    description: "Sit your hips towards your heels and stretch your arms forward comfortably.",
    sets: "Hold for 30 seconds",
    query: "child pose yoga demonstration"
  },
  {
    name: "Downward Dog",
    category: "yoga",
    level: "Intermediate",
    description: "From hands and knees, lift your hips and form an inverted V shape without forcing your heels down.",
    sets: "Hold for 20 seconds",
    query: "downward facing dog yoga pose demonstration"
  },
  {
    name: "Standing Hamstring Stretch",
    category: "flexibility",
    level: "Beginner",
    description: "Place one heel forward and gently hinge at your hips until you feel a comfortable stretch.",
    sets: "Hold 20 seconds each side",
    query: "standing hamstring stretch demonstration"
  },
  {
    name: "Shoulder Stretch",
    category: "flexibility",
    level: "Beginner",
    description: "Bring one arm across your chest and gently support it with your other arm.",
    sets: "Hold 20 seconds each side",
    query: "cross body shoulder stretch demonstration"
  }
];

function getExercise(name) {
  return exercises.find((item) => item.name === name);
}

const workoutPlans = [
  {
    title: "Full Body Foundation",
    category: "strength",
    levels: ["Beginner", "Intermediate", "Advanced"],
    goals: ["General fitness", "Strength", "Fat loss", "Lean gain"],
    exerciseNames: ["Bodyweight Squat", "Push-Up", "Glute Bridge", "Plank"]
  },
  {
    title: "Strength Builder",
    category: "strength",
    levels: ["Intermediate", "Advanced"],
    goals: ["Muscle gain", "Bulk", "Lean gain", "Strength"],
    exerciseNames: ["Bodyweight Squat", "Dumbbell Row", "Reverse Lunge", "Push-Up"]
  },
  {
    title: "Cardio Starter",
    category: "cardio",
    levels: ["Beginner", "Intermediate", "Advanced"],
    goals: ["Fat loss", "Cardio", "Endurance", "General fitness"],
    exerciseNames: ["March in Place", "Jumping Jacks", "Mountain Climbers"]
  },
  {
    title: "Core Strength",
    category: "abs",
    levels: ["Beginner", "Intermediate", "Advanced"],
    goals: ["Abs", "Strength", "General fitness"],
    exerciseNames: ["Plank", "Dead Bug", "Bicycle Crunch"]
  },
  {
    title: "Yoga and Mobility",
    category: "yoga",
    levels: ["Beginner", "Intermediate", "Advanced"],
    goals: ["Flexibility", "General fitness"],
    exerciseNames: ["Cat Cow Stretch", "Child's Pose", "Downward Dog"]
  },
  {
    title: "Flexibility Reset",
    category: "flexibility",
    levels: ["Beginner", "Intermediate", "Advanced"],
    goals: ["Flexibility", "General fitness"],
    exerciseNames: ["Standing Hamstring Stretch", "Shoulder Stretch", "Cat Cow Stretch"]
  }
];

/* =========================================
   WORKOUT LIBRARY
========================================= */

function getSuggestedPlans() {
  const level = profile.level || "Beginner";
  const goal = profile.goal || "General fitness";

  return workoutPlans.filter((plan) =>
    plan.levels.includes(level) &&
    (plan.goals.includes(goal) || goal === "General fitness")
  );
}

function renderWorkouts() {
  const container = $("workoutLibrary");
  if (!container) return;

  const category = $("workoutCategory")?.value || "all";
  const difficulty = $("workoutDifficulty")?.value || "all";

  const suggested = getSuggestedPlans();
  const plans = suggested.length ? suggested : workoutPlans;

  const filtered = plans.filter((plan) => {
    const categoryMatch = category === "all" || plan.category === category;
    const difficultyMatch =
      difficulty === "all" || plan.levels.includes(difficulty);

    return categoryMatch && difficultyMatch;
  });

  container.innerHTML = filtered.map((plan) => `
    <article class="workout-card">
      <span class="workout-tag">${safeText(plan.category)}</span>
      <h3>${safeText(plan.title)}</h3>
      <p>${plan.exerciseNames.length} exercises selected for your session.</p>
      <p class="form-note">Suggested level: ${safeText(profile.level || "Beginner")}</p>
      <button class="primary-btn" type="button" data-workout="${safeText(plan.title)}">
        View Workout
      </button>
    </article>
  `).join("") || "<p>No workouts match these filters.</p>";

  container.querySelectorAll("[data-workout]").forEach((button) => {
    button.addEventListener("click", () => {
      openWorkout(button.dataset.workout);
    });
  });
}

$("workoutCategory")?.addEventListener("change", renderWorkouts);
$("workoutDifficulty")?.addEventListener("change", renderWorkouts);

function openWorkout(title) {
  const plan = workoutPlans.find((item) => item.title === title);
  if (!plan) return;

  activeWorkoutData = plan;

  $("activeWorkoutTitle").textContent = plan.title;

  $("activeWorkoutExercises").innerHTML = plan.exerciseNames.map((name) => {
    const exercise = getExercise(name);

    return `
      <article class="exercise-item">
        <h4>${safeText(exercise.name)}</h4>
        <p>${safeText(exercise.description)}</p>
        <p><strong>${safeText(exercise.sets)}</strong></p>
        <button class="text-btn" type="button" data-video="${safeText(exercise.name)}">
          View demonstration
        </button>
      </article>
    `;
  }).join("");

  $("activeWorkout").classList.remove("hidden");

  $("activeWorkoutExercises").querySelectorAll("[data-video]").forEach((button) => {
    button.addEventListener("click", () => {
      navigateTo("videosSection");

      const target = [...document.querySelectorAll("[data-exercise]")]
        .find((item) => item.dataset.exercise === button.dataset.video);

      target?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });
  });

  $("activeWorkout").scrollIntoView({
    behavior: "smooth"
  });
}

$("closeWorkoutBtn")?.addEventListener("click", () => {
  $("activeWorkout")?.classList.add("hidden");
});

$("completeWorkoutBtn")?.addEventListener("click", async () => {
  if (!activeWorkoutData) return;

  appData.workoutHistory.unshift({
    title: activeWorkoutData.title,
    date: new Date().toISOString(),
    category: activeWorkoutData.category
  });

  await saveCloudData();
  renderProgress();
  updateDashboard();

  $("activeWorkout")?.classList.add("hidden");
  activeWorkoutData = null;

  showToast("Workout completed. Great job!");
});

/* =========================================
   EXERCISE VIDEO LIBRARY
   These open YouTube searches, not a verified
   single video embedded in the app.
========================================= */

function renderVideos() {
  const container = $("videoLibrary");
  if (!container) return;

  container.innerHTML = exercises.map((exercise) => {
    const url =
      "https://www.youtube.com/results?search_query=" +
      encodeURIComponent(exercise.query);

    return `
      <article class="video-card" data-exercise="${safeText(exercise.name)}">
        <div class="video-card-content">
          <span class="workout-tag">${safeText(exercise.category)}</span>
          <h3>${safeText(exercise.name)}</h3>
          <p>${safeText(exercise.description)}</p>
          <p class="form-note">${safeText(exercise.sets)}</p>
          <a class="primary-btn video-open-link"
             href="${url}"
             target="_blank"
             rel="noopener noreferrer">
            Find demonstration
          </a>
        </div>
      </article>
    `;
  }).join("");
}

/* =========================================
   TIMETABLE
========================================= */

$("timetableForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const days = [
    ...document.querySelectorAll('input[name="gymDays"]:checked')
  ].map((input) => input.value);

  if (!days.length) {
    showToast("Please select at least one training day.");
    return;
  }

  appData.timetable = {
    days,
    time: $("gymTime").value,
    duration: $("gymDuration").value
  };

  await saveCloudData();
  renderTimetable();
  updateDashboard();

  showToast("Your gym timetable has been saved.");
});

function renderTimetable() {
  const container = $("savedTimetable");
  if (!container) return;

  const schedule = appData.timetable;

  if (!schedule) {
    container.innerHTML = "<p>No timetable saved yet.</p>";
    return;
  }

  container.innerHTML = `
    <h3>Your saved training schedule</h3>
    <p><strong>Days:</strong> ${schedule.days.map(safeText).join(", ")}</p>
    <p><strong>Time:</strong> ${safeText(schedule.time)}</p>
    <p><strong>Duration:</strong> ${safeText(schedule.duration)} minutes</p>
  `;

  document.querySelectorAll('input[name="gymDays"]').forEach((input) => {
    input.checked = schedule.days.includes(input.value);
  });

  $("gymTime").value = schedule.time;
  $("gymDuration").value = schedule.duration;
}

function updateDashboard() {
  const schedule = appData.timetable;
  const today = getTodayName();
  const todaysSchedule = schedule?.days?.includes(today);

  if ($("todayWorkout")) {
    $("todayWorkout").textContent = todaysSchedule
      ? `Gym at ${schedule.time}`
      : "Not scheduled";
  }

  const dashboardSchedule = $("dashboardSchedule");

  if (dashboardSchedule) {
    dashboardSchedule.innerHTML = todaysSchedule
      ? `
        <p><strong>${safeText(today)}</strong></p>
        <p>Training time: ${safeText(schedule.time)}</p>
        <p>Duration: ${safeText(schedule.duration)} minutes</p>
      `
      : "<p>No workout scheduled for today. Enjoy your rest or gentle movement.</p>";
  }

  if ($("dashboardWater")) {
    $("dashboardWater").textContent = `${appData.water.amount} ml`;
  }
}

/* =========================================
   NUTRITION PLANNER
========================================= */

function renderNutrition() {
  const diet = profile.diet || "Vegetarian";
  const goal = profile.goal || "General fitness";

  if ($("nutritionPreferenceText")) {
    $("nutritionPreferenceText").textContent =
      `Food preference: ${diet}. Allergies or restrictions: ${profile.allergies || "Not specified"}.`;
  }

  if ($("nutritionGoalText")) {
    $("nutritionGoalText").textContent =
      `Your selected fitness goal: ${goal}.`;
  }

  const meals = {
    Vegetarian: {
      breakfast: "Oats with milk or curd, fruit and nuts.",
      lunch: "Rice or roti, dal, vegetables and curd.",
      snack: "Fruit, roasted chana or yoghurt.",
      dinner: "Roti, paneer or dal and cooked vegetables.",
      pre: "Banana, toast or oats before exercise.",
      post: "Dal, paneer, curd or milk with a balanced meal.",
      protein: "Vegetarian protein sources include dal, beans, chickpeas, paneer, milk, curd, tofu, soy foods and nuts."
    },
    "Non-vegetarian": {
      breakfast: "Eggs with wholegrain toast and fruit.",
      lunch: "Rice or roti, chicken or fish, vegetables and curd.",
      snack: "Fruit, yoghurt or boiled eggs.",
      dinner: "Fish, chicken or eggs with vegetables and rice or roti.",
      pre: "Banana, toast or oats before exercise.",
      post: "Eggs, fish, chicken or curd with carbohydrates.",
      protein: "Protein food options include eggs, fish, chicken, milk, curd, dal, beans and chickpeas."
    },
    Eggetarian: {
      breakfast: "Eggs, wholegrain toast and fruit.",
      lunch: "Rice or roti, dal, vegetables and curd.",
      snack: "Fruit, yoghurt or boiled eggs.",
      dinner: "Egg curry, dal or paneer with vegetables and roti.",
      pre: "Banana, toast or oats before exercise.",
      post: "Eggs, paneer, dal or curd with a balanced meal.",
      protein: "Try eggs, dairy, dal, beans, chickpeas, paneer and tofu."
    },
    Vegan: {
      breakfast: "Oats with fortified soy milk, fruit and nuts.",
      lunch: "Rice or roti, dal, chickpeas and vegetables.",
      snack: "Fruit, roasted chana or soy yoghurt.",
      dinner: "Tofu, beans or lentils with vegetables and rice.",
      pre: "Banana, toast or oats before exercise.",
      post: "Tofu, soy foods, beans or lentils with carbohydrates.",
      protein: "Vegan protein sources include tofu, tempeh, soy foods, beans, lentils, chickpeas, peas, nuts and seeds."
    }
  };

  const choice = meals[diet] || meals.Vegetarian;

  $("breakfastSuggestion").textContent = choice.breakfast;
  $("lunchSuggestion").textContent = choice.lunch;
  $("snackSuggestion").textContent = choice.snack;
  $("dinnerSuggestion").textContent = choice.dinner;
  $("preWorkoutFood").innerHTML = `<p>${safeText(choice.pre)}</p>`;
  $("postWorkoutFood").innerHTML = `<p>${safeText(choice.post)}</p>`;
  $("proteinSuggestion").textContent = choice.protein;
}

/* =========================================
   REMINDERS AND NOTIFICATIONS
========================================= */

$("notificationPermissionBtn")?.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    setMessage(
      "reminderStatus",
      "This browser does not support notifications.",
      true
    );
    return;
  }

  const permission = await Notification.requestPermission();

  if (permission === "granted") {
    setMessage(
      "reminderStatus",
      "Notifications enabled. Save your reminder settings."
    );
    showToast("Browser notifications enabled.");
  } else {
    setMessage(
      "reminderStatus",
      "Notifications were not enabled. Check browser permissions.",
      true
    );
  }
});

$("reminderForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  appData.reminders = {
    gym: $("gymReminder").checked,
    meals: $("mealReminder").checked,
    water: $("waterReminder").checked,
    start: $("reminderStart").value,
    end: $("reminderEnd").value,
    interval: Number($("waterInterval").value)
  };

  await saveCloudData();
  startReminderChecker();

  setMessage("reminderStatus", "Your reminder settings have been saved.");
});

function loadReminderSettings() {
  const settings = appData.reminders;

  if ($("gymReminder")) $("gymReminder").checked = settings.gym;
  if ($("mealReminder")) $("mealReminder").checked = settings.meals;
  if ($("waterReminder")) $("waterReminder").checked = settings.water;
  if ($("reminderStart")) $("reminderStart").value = settings.start;
  if ($("reminderEnd")) $("reminderEnd").value = settings.end;
  if ($("waterInterval")) {
    $("waterInterval").value = String(settings.interval);
  }
}

function notifyUser(title, body) {
  if (
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) return;

  try {
    new Notification(title, { body });
  } catch (error) {
    console.warn("Notification unavailable:", error);
  }
}

function isWithinReminderHours(now) {
  const current = now.getHours() * 60 + now.getMinutes();

  const [startHour, startMinute] =
    appData.reminders.start.split(":").map(Number);

  const [endHour, endMinute] =
    appData.reminders.end.split(":").map(Number);

  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;

  if (start <= end) {
    return current >= start && current <= end;
  }

  // Also supports reminder periods that cross midnight.
  return current >= start || current <= end;
}

function startReminderChecker() {
  stopReminderChecker();
  loadReminderSettings();

  reminderTimer = setInterval(() => {
    const now = new Date();
    const time = getTimeString();
    const minuteKey = `${localDateKey()}-${time}`;

    if (minuteKey === lastReminderMinute) return;
    if (!isWithinReminderHours(now)) return;

    lastReminderMinute = minuteKey;

    const settings = appData.reminders;

    if (
      settings.gym &&
      appData.timetable &&
      appData.timetable.days.includes(getTodayName()) &&
      appData.timetable.time === time
    ) {
      notifyUser(
        "M.M FITNESS — Gym time",
        "Your scheduled workout is coming up."
      );
    }

    if (settings.meals) {
      const mealTimes = {
        "07:30": "Breakfast time",
        "13:00": "Lunch time",
        "16:30": "Evening snack time",
        "20:00": "Dinner time"
      };

      if (mealTimes[time]) {
        notifyUser(
          "M.M FITNESS — Meal reminder",
          mealTimes[time]
        );
      }
    }

    if (
      settings.water &&
      now.getMinutes() === 0 &&
      now.getHours() % Math.max(
        1,
        Math.round(settings.interval / 60)
      ) === 0
    ) {
      notifyUser(
        "M.M FITNESS — Hydration",
        "Take a moment to drink water if you need it."
      );
    }
  }, 15000);
}

function stopReminderChecker() {
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
}

/* =========================================
   WATER TRACKER
========================================= */

function ensureTodayWater() {
  if (appData.water.date !== localDateKey()) {
    appData.water.date = localDateKey();
    appData.water.amount = 0;
  }
}

async function addWater(amount) {
  ensureTodayWater();

  const value = Number(amount);

  if (!Number.isFinite(value) || value <= 0 || value > 3000) {
    showToast("Enter a valid water amount.");
    return;
  }

  appData.water.amount += value;

  await saveCloudData();
  renderWater();
  renderProgress();
  updateDashboard();
}

document.querySelectorAll("[data-water]").forEach((button) => {
  button.addEventListener("click", () => {
    addWater(Number(button.dataset.water));
  });
});

$("addCustomWater")?.addEventListener("click", async () => {
  const amount = Number($("customWater").value);

  if (!amount) {
    showToast("Enter an amount in ml.");
    return;
  }

  await addWater(amount);
  $("customWater").value = "";
});

$("saveWaterTarget")?.addEventListener("click", async () => {
  const target = Number($("waterTarget").value);

  if (target < 250 || target > 6000) {
    showToast("Choose a target between 250 and 6000 ml.");
    return;
  }

  appData.water.target = target;

  await saveCloudData();
  renderWater();

  showToast("Water target updated.");
});

$("resetWaterBtn")?.addEventListener("click", async () => {
  if (!confirm("Reset today's water intake?")) return;

  appData.water.amount = 0;
  appData.water.date = localDateKey();

  await saveCloudData();
  renderWater();
  renderProgress();
  updateDashboard();
});

function renderWater() {
  ensureTodayWater();

  const amount = appData.water.amount;
  const target = appData.water.target;
  const percentage = Math.min(
    100,
    Math.round((amount / target) * 100)
  );

  if ($("waterAmount")) $("waterAmount").textContent = `${amount} ml`;
  if ($("waterTargetText")) {
    $("waterTargetText").textContent = `Daily target: ${target} ml`;
  }
  if ($("waterPercentage")) {
    $("waterPercentage").textContent = `${percentage}%`;
  }
  if ($("waterProgressBar")) {
    $("waterProgressBar").style.width = `${percentage}%`;
  }
  if ($("waterTarget")) $("waterTarget").value = target;
  if ($("dashboardWater")) {
    $("dashboardWater").textContent = `${amount} ml`;
  }
}

/* =========================================
   PROGRESS AND WEIGHT HISTORY
========================================= */

function renderProgress() {
  if ($("completedWorkoutCount")) {
    $("completedWorkoutCount").textContent =
      appData.workoutHistory.length;
  }

  if ($("progressWeight")) {
    $("progressWeight").textContent =
      `${profile.weight || "--"} kg`;
  }

  if ($("progressWater")) {
    $("progressWater").textContent =
      `${appData.water.amount} ml`;
  }

  const weightHistory = $("weightHistory");
  const workoutHistory = $("workoutHistory");

  if (weightHistory) {
    weightHistory.innerHTML = appData.weightHistory.length
      ? appData.weightHistory.map((entry) => `
          <div>
            <strong>${safeText(entry.weight)} kg</strong>
            <small>${safeText(new Date(entry.date).toLocaleDateString())}</small>
          </div>
        `).join("")
      : "<p>No weight entries recorded yet.</p>";
  }

  if (workoutHistory) {
    workoutHistory.innerHTML = appData.workoutHistory.length
      ? appData.workoutHistory.slice(0, 20).map((entry) => `
          <div>
            <strong>${safeText(entry.title)}</strong>
            <small>${safeText(new Date(entry.date).toLocaleString())}</small>
          </div>
        `).join("")
      : "<p>Your completed workouts will appear here.</p>";
  }
}

$("weightForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const weight = Number($("newWeight").value);

  if (weight < 20 || weight > 350) {
    showToast("Enter a valid weight.");
    return;
  }

  profile.weight = weight;

  appData.weightHistory.unshift({
    weight,
    date: new Date().toISOString()
  });

  await saveCloudData();

  $("newWeight").value = "";
  renderProgress();
  fillProfileForm();

  showToast("Weight entry saved.");
});

/* =========================================
   BMI CALCULATOR
========================================= */

$("bmiForm")?.addEventListener("submit", (event) => {
  event.preventDefault();

  const height = Number($("bmiHeight").value) / 100;
  const weight = Number($("bmiWeight").value);

  if (!height || !weight || height <= 0) {
    showToast("Enter valid height and weight.");
    return;
  }

  const bmi = weight / (height * height);

  let category = "Within the adult reference range";

  if (bmi < 18.5) {
    category = "Below the adult reference range";
  } else if (bmi >= 25 && bmi < 30) {
    category = "Above the adult reference range";
  } else if (bmi >= 30) {
    category = "Higher adult BMI range";
  }

  $("bmiValue").textContent = bmi.toFixed(1);
  $("bmiCategory").textContent = category;
  $("bmiResult").classList.remove("hidden");
});

/* =========================================
   CYCLE WELLNESS
========================================= */

$("cycleForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (profile.gender !== "Women") return;

  const start = $("periodStart").value;
  const end = $("periodEnd").value;

  if (!start || !end) {
    showToast("Please enter both dates.");
    return;
  }

  if (end < start) {
    showToast("The end date cannot be before the start date.");
    return;
  }

  appData.cycle = { start, end };

  await saveCloudData();

  $("cycleResult").textContent =
    `Your dates were saved: ${start} to ${end}. This tracker does not predict your cycle.`;

  showToast("Cycle details saved.");
});

$("cycleRestDayBtn")?.addEventListener("click", () => {
  showToast("Rest day selected. Gentle movement or rest is okay.");
});

/* =========================================
   FITNESS ASSISTANT
   Live AI requires a secure backend.
========================================= */

$("chatForm")?.addEventListener("submit", (event) => {
  event.preventDefault();

  const input = $("chatInput");
  const message = input.value.trim();

  if (!message) return;

  const chat = $("chatMessages");

  const userMessage = document.createElement("div");
  userMessage.className = "chat-message user-message";
  userMessage.textContent = message;
  chat.appendChild(userMessage);

  const response = document.createElement("div");
  response.className = "chat-message bot-message";
  response.textContent =
    "Thanks for your question! The live AI assistant needs a secure server connection that has not been configured yet. You can use the workout library, nutrition planner and profile tools in the meantime. For medical or injury concerns, contact a qualified professional.";

  chat.appendChild(response);

  input.value = "";
  chat.scrollTop = chat.scrollHeight;
});

/* =========================================
   INTRO AND STARTUP
========================================= */

setAuthMode(false);

// Keep the intro visible briefly, then allow Firebase
// to decide whether the user should see login or dashboard.
if ($("introScreen")) {
  setTimeout(() => {
    $("introScreen").classList.add("hidden");

    if (!currentUser) {
      showAuth();
    }
  }, 2200);
}
