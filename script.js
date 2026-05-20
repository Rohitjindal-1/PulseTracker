// ------------------------ STATE & STORAGE ------------------------
const STORAGE_PREFIX = 'pulse_wellness_';

function getUserKeys(username) {
  const safe = username.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  return {
    data: `${STORAGE_PREFIX}${safe}_data`,
    settings: `${STORAGE_PREFIX}${safe}_settings`
  };
}

let Current = {
  username: null,
  habits: [], // { id, name }
  history: {}, // { habitId: { dateString: boolean } }
  water: { count: 0, date: '' },
  mood: '😊 Great',
  journal: '',
  activities: { meditate: 0, walk: 0, stretch: 0, read: 0, date: '' },
  goals: [], // { id, name, completed }
  pomodoroSessions: 0,
  streak: { current: 0, best: 0, lastLoginDate: '' }
};

let Settings = {
  theme: 'light'
};

// ------------------------ CORE LOGIC ------------------------

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadUser(username) {
  const keys = getUserKeys(username);
  
  // Load Settings
  const storedSettings = localStorage.getItem(keys.settings);
  if (storedSettings) {
    Settings = JSON.parse(storedSettings);
  } else {
    Settings = { theme: 'light' };
  }
  applyTheme(Settings.theme);

  // Load Data
  const storedData = localStorage.getItem(keys.data);
  if (storedData) {
    const parsed = JSON.parse(storedData);
    Current = { ...Current, ...parsed };
  } else {
    // Defaults for new user
    Current = {
      username: username,
      habits: [],
      history: {},
      water: { count: 0, date: getTodayStr() },
      mood: '😊 Great',
      journal: '',
      activities: { meditate: 0, walk: 0, stretch: 0, read: 0, date: getTodayStr() },
      goals: [],
      pomodoroSessions: 0,
      streak: { current: 0, best: 0, lastLoginDate: '' }
    };
  }
  
  Current.username = username;
  
  // Daily resets
  const today = getTodayStr();
  if (Current.activities.date !== today) {
    Current.activities = { meditate: 0, walk: 0, stretch: 0, read: 0, date: today };
  }
  if (Current.water.date !== today) {
    Current.water = { count: 0, date: today };
  }

  updateStreak(today);
  saveUser();
}

function saveUser() {
  if (!Current.username) return;
  const keys = getUserKeys(Current.username);
  localStorage.setItem(keys.data, JSON.stringify(Current));
  localStorage.setItem(keys.settings, JSON.stringify(Settings));
}

function updateStreak(today) {
  if (Current.streak.lastLoginDate === today) return; // Already logged in today
  
  if (!Current.streak.lastLoginDate) {
    // First time login
    Current.streak.current = 1;
    Current.streak.best = 1;
  } else {
    const lastDate = new Date(Current.streak.lastLoginDate);
    const currentDate = new Date(today);
    const diffTime = Math.abs(currentDate - lastDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    
    if (diffDays === 1) {
      Current.streak.current += 1;
      if (Current.streak.current > Current.streak.best) {
        Current.streak.best = Current.streak.current;
      }
    } else if (diffDays > 1) {
      Current.streak.current = 1; // Streak broken
    }
  }
  Current.streak.lastLoginDate = today;
}

function applyTheme(themeName) {
  document.documentElement.setAttribute('data-theme', themeName);
  Settings.theme = themeName;
  const toggle = document.getElementById('themeToggle');
  if(toggle) toggle.checked = (themeName === 'dark');
}

// ------------------------ APP CONTROLLER ------------------------

const App = {
  pomodoroTimer: null,
  pomodoroTimeLeft: 25 * 60,
  pomodoroIsRunning: false,

  init() {
    this.cacheDOM();
    this.bindEvents();
    this.checkAuth();
    this.renderDate();
  },

  cacheDOM() {
    this.authView = document.getElementById('auth-view');
    this.appView = document.getElementById('app-view');
    this.usernameInput = document.getElementById('username-input');
    this.welcomeSpan = document.getElementById('welcome-msg');
    this.currentDateSpan = document.getElementById('currentDate');
    this.navItems = document.querySelectorAll('.nav-item');
    this.tabContents = document.querySelectorAll('.tab-content');
    
    // Stats & Elements
    this.streakDisplay = document.getElementById('streakDisplay');
    this.quoteBox = document.getElementById('quoteBox');
    
    // Water
    this.waterDisplay = document.getElementById('waterDisplay');
    this.waterProgressFill = document.getElementById('waterProgressFill');
    
    // Habits
    this.habitList = document.getElementById('habitsList');
    this.habitNameInput = document.getElementById('habitNameInput');
    
    // Goals
    this.goalsList = document.getElementById('goalsList');
    this.goalNameInput = document.getElementById('goalNameInput');
    this.goalsProgressFill = document.getElementById('goalsProgressFill');
    this.goalsPercentText = document.getElementById('goalsPercentText');
    
    // Pomodoro
    this.pomodoroDisplay = document.getElementById('pomodoroDisplay');
    this.pomodoroMessage = document.getElementById('pomodoroMessage');
    this.sessionTracker = document.getElementById('sessionTracker');
    
    // Mood & Journal
    this.journalInput = document.getElementById('journalInput');
    
    // Settings
    this.settingsUsername = document.getElementById('settingsUsername');
    this.themeToggle = document.getElementById('themeToggle');
  },

  bindEvents() {
    // Auth
    document.getElementById('login-btn').addEventListener('click', () => this.login());
    document.getElementById('logout-btn').addEventListener('click', () => this.logout());
    
    // Navigation
    this.navItems.forEach(item => {
      item.addEventListener('click', () => this.switchTab(item.dataset.target));
    });

    // Habits
    document.getElementById('addHabitBtn').addEventListener('click', () => this.addHabit());
    this.habitNameInput.addEventListener('keypress', (e) => { if(e.key === 'Enter') this.addHabit(); });
    
    // Water
    document.getElementById('waterMinusBtn').addEventListener('click', () => this.updateWater(-1));
    document.getElementById('waterPlusBtn').addEventListener('click', () => this.updateWater(1));
    
    // Goals
    document.getElementById('addGoalBtn').addEventListener('click', () => this.addGoal());
    this.goalNameInput.addEventListener('keypress', (e) => { if(e.key === 'Enter') this.addGoal(); });
    
    // Pomodoro
    document.getElementById('pomodoroStartBtn').addEventListener('click', () => this.togglePomodoro());
    document.getElementById('pomodoroResetBtn').addEventListener('click', () => this.resetPomodoro());
    
    // Mood & Journal
    document.querySelectorAll('.mood-btn').forEach(btn => {
      btn.addEventListener('click', () => this.setMood(btn.dataset.mood));
    });
    document.getElementById('saveJournalBtn').addEventListener('click', () => this.saveJournal());
    
    // Activities
    document.querySelectorAll('.activity-item').forEach(el => {
      el.addEventListener('click', () => this.logActivity(el.dataset.activity));
    });

    // Settings
    this.themeToggle.addEventListener('change', (e) => {
      applyTheme(e.target.checked ? 'dark' : 'light');
      saveUser();
    });
    document.getElementById('resetDataBtn').addEventListener('click', () => this.resetData());
  },

  // --- Auth Methods ---
  login() {
    const name = this.usernameInput.value.trim();
    if (!name) return alert("Please enter your name");
    loadUser(name);
    this.showApp();
    this.renderAll();
    this.randomQuote();
  },
  
  logout() {
    saveUser(); // Save before exiting
    Current.username = null;
    this.authView.classList.remove('hidden');
    this.appView.classList.add('hidden');
    this.usernameInput.value = '';
    
    // Stop pomodoro
    if(this.pomodoroIsRunning) this.togglePomodoro();
  },
  
  checkAuth() {
    if (Current.username) {
      this.showApp();
      this.renderAll();
      this.randomQuote();
    } else {
      this.authView.classList.remove('hidden');
      this.appView.classList.add('hidden');
    }
  },
  
  showApp() {
    this.authView.classList.add('hidden');
    this.appView.classList.remove('hidden');
    this.welcomeSpan.innerText = Current.username;
    this.settingsUsername.innerText = Current.username;
    document.getElementById('navUserInitial').innerText = Current.username.charAt(0).toUpperCase();
  },

  switchTab(targetId) {
    this.navItems.forEach(item => item.classList.remove('active'));
    this.tabContents.forEach(content => content.classList.remove('active'));
    
    document.querySelector(`.nav-item[data-target="${targetId}"]`).classList.add('active');
    document.getElementById(targetId).classList.add('active');
    
    if(targetId === 'analytics') this.renderAnalytics();
  },

  // --- Habits ---
  addHabit() {
    const name = this.habitNameInput.value.trim();
    if (!name) return;
    Current.habits.push({ id: 'h_' + Date.now(), name });
    saveUser();
    this.habitNameInput.value = '';
    this.renderHabits();
  },
  
  toggleHabit(id) {
    const today = getTodayStr();
    if (!Current.history[id]) Current.history[id] = {};
    Current.history[id][today] = !Current.history[id][today];
    saveUser();
    this.renderHabits();
  },
  
  deleteHabit(id) {
    if(confirm("Delete this habit?")) {
      Current.habits = Current.habits.filter(h => h.id !== id);
      delete Current.history[id];
      saveUser();
      this.renderHabits();
    }
  },

  // --- Water ---
  updateWater(delta) {
    Current.water.count = Math.max(0, Current.water.count + delta);
    saveUser();
    this.renderWater();
  },

  // --- Goals ---
  addGoal() {
    const name = this.goalNameInput.value.trim();
    if (!name) return;
    Current.goals.push({ id: 'g_' + Date.now(), name, completed: false });
    saveUser();
    this.goalNameInput.value = '';
    this.renderGoals();
  },
  
  toggleGoal(id) {
    const goal = Current.goals.find(g => g.id === id);
    if(goal) {
      goal.completed = !goal.completed;
      saveUser();
      this.renderGoals();
    }
  },
  
  deleteGoal(id) {
    Current.goals = Current.goals.filter(g => g.id !== id);
    saveUser();
    this.renderGoals();
  },

  // --- Pomodoro ---
  updatePomodoroDisplay() {
    const m = Math.floor(this.pomodoroTimeLeft / 60).toString().padStart(2, '0');
    const s = (this.pomodoroTimeLeft % 60).toString().padStart(2, '0');
    this.pomodoroDisplay.innerText = `${m}:${s}`;
  },
  
  togglePomodoro() {
    const btn = document.getElementById('pomodoroStartBtn');
    const circle = document.querySelector('.timer-circle');
    
    if (this.pomodoroIsRunning) {
      clearInterval(this.pomodoroTimer);
      this.pomodoroIsRunning = false;
      btn.innerHTML = '<i class="fas fa-play"></i> Start Focus';
      circle.classList.remove('running');
      this.pomodoroMessage.innerText = "Timer paused. Take a breath.";
    } else {
      this.pomodoroIsRunning = true;
      btn.innerHTML = '<i class="fas fa-pause"></i> Pause';
      circle.classList.add('running');
      this.pomodoroMessage.innerText = "Focus time! You got this.";
      
      this.pomodoroTimer = setInterval(() => {
        this.pomodoroTimeLeft--;
        this.updatePomodoroDisplay();
        
        if (this.pomodoroTimeLeft <= 0) {
          clearInterval(this.pomodoroTimer);
          this.pomodoroIsRunning = false;
          circle.classList.remove('running');
          btn.innerHTML = '<i class="fas fa-play"></i> Start Focus';
          
          // Complete session
          Current.pomodoroSessions++;
          saveUser();
          this.renderPomodoroSessions();
          
          // Reset timer
          this.pomodoroTimeLeft = 25 * 60;
          this.updatePomodoroDisplay();
          this.pomodoroMessage.innerText = "Session complete! Great job! Take a 5 min break.";
          
          // Try to play sound/notify if allowed
          if(window.Notification && Notification.permission === "granted") {
            new Notification("Pomodoro Complete!", { body: "Great job focusing. Time for a break!" });
          }
        }
      }, 1000);
    }
  },
  
  resetPomodoro() {
    clearInterval(this.pomodoroTimer);
    this.pomodoroIsRunning = false;
    this.pomodoroTimeLeft = 25 * 60;
    this.updatePomodoroDisplay();
    document.getElementById('pomodoroStartBtn').innerHTML = '<i class="fas fa-play"></i> Start Focus';
    document.querySelector('.timer-circle').classList.remove('running');
    this.pomodoroMessage.innerText = "Ready to focus?";
  },

  // --- Mood & Journal & Activities ---
  setMood(moodStr) {
    Current.mood = moodStr;
    saveUser();
    this.renderMoodJournal();
  },
  
  saveJournal() {
    Current.journal = this.journalInput.value;
    saveUser();
    alert("Reflection saved! 🌟");
  },
  
  logActivity(act) {
    Current.activities[act] = (Current.activities[act] || 0) + 1;
    saveUser();
    this.renderActivities();
  },

  // --- Settings ---
  resetData() {
    if(confirm("Are you sure you want to reset ALL data? This cannot be undone.")) {
      const keys = getUserKeys(Current.username);
      localStorage.removeItem(keys.data);
      localStorage.removeItem(keys.settings);
      location.reload();
    }
  },

  // --- Render Methods ---
  renderAll() {
    this.renderStreak();
    this.renderHabits();
    this.renderWater();
    this.renderGoals();
    this.renderMoodJournal();
    this.renderActivities();
    this.updatePomodoroDisplay();
    this.renderPomodoroSessions();
  },
  
  renderStreak() {
    this.streakDisplay.innerText = `${Current.streak.current} Day Streak`;
  },

  renderHabits() {
    const today = getTodayStr();
    
    // Dashboard summary
    const total = Current.habits.length;
    let done = 0;
    Current.habits.forEach(h => { if(Current.history[h.id]?.[today]) done++; });
    const percent = total ? Math.round((done / total) * 100) : 0;
    document.getElementById('dailyHabitsProgress').style.width = percent + '%';
    document.getElementById('dailyHabitsPercentText').innerText = percent + '%';

    // Detailed List in Habits Tab
    if (Current.habits.length === 0) {
      this.habitList.innerHTML = '<div class="empty-state"><i class="fas fa-seedling"></i><p>Add your first habit above to get started.</p></div>';
      return;
    }

    this.habitList.innerHTML = Current.habits.map(h => {
      const isDone = Current.history[h.id]?.[today];
      return `
        <div class="list-item ${isDone ? 'done' : ''}">
          <span>${this.escape(h.name)}</span>
          <div style="display:flex; gap:8px;">
            <button class="btn ${isDone ? 'btn-outline' : 'btn-primary'}" onclick="App.toggleHabit('${h.id}')">
              ${isDone ? '<i class="fas fa-undo"></i> Undo' : '<i class="fas fa-check"></i> Done'}
            </button>
            <button class="icon-btn" onclick="App.deleteHabit('${h.id}')"><i class="fas fa-trash"></i></button>
          </div>
        </div>
      `;
    }).join('');
  },

  renderWater() {
    this.waterDisplay.innerText = Current.water.count;
    const p = Math.min((Current.water.count / 8) * 100, 100);
    this.waterProgressFill.style.width = p + '%';
  },

  renderGoals() {
    const total = Current.goals.length;
    const completed = Current.goals.filter(g => g.completed).length;
    const percent = total ? Math.round((completed / total) * 100) : 0;
    
    this.goalsPercentText.innerText = percent + '%';
    this.goalsProgressFill.style.width = percent + '%';

    if (Current.goals.length === 0) {
      this.goalsList.innerHTML = '<div class="empty-state"><i class="fas fa-bullseye"></i><p>Set a new goal to track your progress.</p></div>';
      return;
    }

    this.goalsList.innerHTML = Current.goals.map(g => `
      <div class="list-item ${g.completed ? 'done' : ''}">
        <span>${this.escape(g.name)}</span>
        <div class="goal-actions">
           <button class="icon-btn" onclick="App.toggleGoal('${g.id}')" style="color: ${g.completed ? 'var(--success)' : 'var(--text-muted)'}">
             <i class="fas fa-check-circle"></i>
           </button>
           <button class="icon-btn" onclick="App.deleteGoal('${g.id}')">
             <i class="fas fa-trash"></i>
           </button>
        </div>
      </div>
    `).join('');
  },

  renderPomodoroSessions() {
    let html = '';
    const maxDots = 8;
    for(let i=0; i<maxDots; i++) {
      html += `<div class="session-dot ${i < Current.pomodoroSessions ? 'filled' : ''}"></div>`;
    }
    this.sessionTracker.innerHTML = html;
  },

  renderMoodJournal() {
    this.journalInput.value = Current.journal || '';
    document.querySelectorAll('.mood-btn').forEach(btn => {
      if(btn.dataset.mood === Current.mood) {
        btn.classList.add('active-mood');
      } else {
        btn.classList.remove('active-mood');
      }
    });
  },

  renderActivities() {
    document.getElementById('meditateCount').innerText = Current.activities.meditate || 0;
    document.getElementById('walkCount').innerText = Current.activities.walk || 0;
    document.getElementById('stretchCount').innerText = Current.activities.stretch || 0;
    document.getElementById('readCount').innerText = Current.activities.read || 0;
  },
  
  renderAnalytics() {
    const today = getTodayStr();
    
    // Habits
    const tHabits = Current.habits.length;
    let dHabits = 0;
    Current.habits.forEach(h => { if(Current.history[h.id]?.[today]) dHabits++; });
    const hPercent = tHabits ? Math.round((dHabits/tHabits)*100) : 0;
    document.getElementById('analyticsHabits').style.width = hPercent + '%';
    document.getElementById('analyticsHabits').innerText = hPercent + '%';
    
    // Water
    const wPercent = Math.min((Current.water.count / 8) * 100, 100);
    document.getElementById('analyticsWater').style.width = wPercent + '%';
    document.getElementById('analyticsWater').innerText = Math.round(wPercent) + '%';
    
    // Goals
    const tGoals = Current.goals.length;
    const cGoals = Current.goals.filter(g => g.completed).length;
    const gPercent = tGoals ? Math.round((cGoals/tGoals)*100) : 0;
    document.getElementById('analyticsGoals').style.width = gPercent + '%';
    document.getElementById('analyticsGoals').innerText = gPercent + '%';
    
    // Pomodoro (just a representation of max 8 sessions per day)
    const pPercent = Math.min((Current.pomodoroSessions / 8) * 100, 100);
    document.getElementById('analyticsFocus').style.width = pPercent + '%';
    document.getElementById('analyticsFocus').innerText = Current.pomodoroSessions + ' Sessions';
  },

  // --- Utils ---
  renderDate() {
    const d = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    this.currentDateSpan.innerText = d.toLocaleDateString('en-US', options);
  },
  
  randomQuote() {
    const quotes = [
      "✨ Believe you can and you're halfway there.",
      "💧 Water is the driving force of all nature.",
      "📚 Small habits, remarkable results.",
      "🧘 Inhale peace, exhale stress.",
      "⚡ Consistency over intensity.",
      "🌿 Take care of your body, it's the only place you have to live.",
      "🚀 You are capable of amazing things.",
      "🔥 The secret of your future is hidden in your daily routine."
    ];
    this.quoteBox.innerText = `"${quotes[Math.floor(Math.random() * quotes.length)]}"`;
  },
  
  escape(str) {
    return str.replace(/[&<>]/g, function(m){
      if(m==='&') return '&amp;';
      if(m==='<') return '&lt;';
      if(m==='>') return '&gt;';
      return m;
    });
  }
};

window.App = App;
document.addEventListener('DOMContentLoaded', () => {
  // Check for notification permission for Pomodoro
  if ("Notification" in window && Notification.permission !== "granted" && Notification.permission !== "denied") {
    Notification.requestPermission();
  }
  App.init();
});
