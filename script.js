// =================================================================
// CONFIGURATION
// =================================================================
// !! مهم جدًا !! الصق رابط الـ API الذي نسخته من Google Apps Script هنا
const API_URL = "https://script.google.com/macros/s/AKfycbzUqW_qL23h9THexCxNOavCyhILDfL36-XWlmNBLFohCpI2jNnDfIGDRzqBLw6RZIGUrw/exec";

// =================================================================
// GLOBAL VARIABLES
// =================================================================
let studentId = "";
let currentVideoId = "";
let player;
let timeTracker;

// =================================================================
// DOM ELEMENTS
// =================================================================
const views = {
    login: document.getElementById('login-container'),
    videoList: document.getElementById('video-list-container'),
    videoPlayer: document.getElementById('video-player-container')
};
const studentNameInput = document.getElementById('studentNameInput');
const loginBtn = document.getElementById('login-btn');
const studentNameDisplay = document.getElementById('studentNameDisplay');
const videoListDiv = document.getElementById('video-list');
const backToListBtn = document.getElementById('back-to-list-btn');
const videoTitle = document.getElementById('video-title');
const questionsListDiv = document.getElementById('questions-list');
const questionTextArea = document.getElementById('question-text');
const submitQuestionBtn = document.getElementById('submit-question-btn');

// =================================================================
// API HELPER FUNCTION
// =================================================================
async function callApi(action, payload = {}) {
    // Show a loader or some indicator if you want
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, payload }),
            redirect: 'follow' // Important for Google Apps Script
        });

        if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
        
        const result = await response.json();

        if (result.status === 'error') throw new Error(result.message);
        
        return result.data;
    } catch (error) {
        console.error('API Call Failed:', action, error);
        alert(`حدث خطأ في الاتصال بالخادم: ${error.message}`);
        throw error;
    }
}

// =================================================================
// VIEW MANAGEMENT
// =================================================================
function showView(viewName) {
    Object.values(views).forEach(view => view.classList.remove('active-view'));
    views[viewName].classList.add('active-view');
}

// =================================================================
// STUDENT LOGIN & VIDEO LIST
// =================================================================
async function handleLogin() {
    const name = studentNameInput.value.trim();
    if (!name) {
        alert('الرجاء إدخال اسمك.');
        return;
    }
    studentId = name;
    studentNameDisplay.innerText = studentId;
    showView('videoList');
    
    videoListDiv.innerHTML = '<div class="loader"></div>'; // Show loader
    try {
        const videos = await callApi('getActiveVideos');
        renderVideoList(videos);
    } catch (error) {
        videoListDiv.innerHTML = '<p>حدث خطأ أثناء تحميل الفيديوهات.</p>';
    }
}

function renderVideoList(videos) {
    videoListDiv.innerHTML = ''; // Clear loader
    if (videos.length === 0) {
        videoListDiv.innerHTML = '<p>لا توجد فيديوهات متاحة حالياً.</p>';
        return;
    }
    videos.forEach(video => {
        const item = document.createElement('div');
        item.className = 'video-item';
        item.innerText = video.title;
        item.onclick = () => handlePlayVideo(video.id, video.title);
        videoListDiv.appendChild(item);
    });
}

// =================================================================
// VIDEO PLAYER & Q&A
// =================================================================
function handlePlayVideo(videoId, videoTitle) {
    currentVideoId = videoId;
    videoTitle.innerText = videoTitle;
    showView('videoPlayer');

    // Destroy any existing player to prevent conflicts
    if (player && typeof player.destroy === 'function') {
        player.destroy();
    }
    
    // Create a new player instance
    player = new YT.Player('player', {
        videoId: videoId,
        events: {
            'onReady': e => e.target.playVideo(),
            'onStateChange': onPlayerStateChange
        }
    });

    loadQuestions(videoId);
}

async function loadQuestions(videoId) {
    questionsListDiv.innerHTML = '<div class="loader"></div>';
    try {
        const questions = await callApi('getQuestionsForVideo', { videoId });
        renderQuestions(questions);
    } catch (error) {
        questionsListDiv.innerHTML = '<p>حدث خطأ أثناء تحميل الأسئلة.</p>';
    }
}

function renderQuestions(questions) {
    questionsListDiv.innerHTML = '';
    if (questions.length === 0) {
        questionsListDiv.innerHTML = '<p>لا توجد أسئلة لهذا الفيديو بعد. كن أول من يسأل!</p>';
    } else {
        questions.forEach(q => {
            const item = document.createElement('div');
            item.className = 'question-block';
            item.innerHTML = `
                <p><strong>${q.student}:</strong> ${q.question}</p>
                <div class="answer">${q.answer}</div>
            `;
            questionsListDiv.appendChild(item);
        });
    }
}

async function handleSubmitQuestion() {
    const text = questionTextArea.value.trim();
    if (!text) {
        alert('لا يمكن إرسال سؤال فارغ.');
        return;
    }
    
    submitQuestionBtn.disabled = true;
    submitQuestionBtn.innerText = 'جارٍ الإرسال...';

    try {
        await callApi('submitQuestion', {
            videoId: currentVideoId,
            studentId: studentId,
            questionText: text
        });
        questionTextArea.value = '';
        loadQuestions(currentVideoId); // Refresh Q&A list
    } finally {
        submitQuestionBtn.disabled = false;
        submitQuestionBtn.innerText = 'إرسال السؤال';
    }
}

function handleBackToList() {
    if (player && typeof player.destroy === 'function') {
        player.destroy();
        player = null;
    }
    stopTracking();
    showView('videoList');
}

// =================================================================
// TRACKING LOGIC
// =================================================================
function onPlayerStateChange(event) {
    if (event.data == YT.PlayerState.PLAYING) {
        startTracking();
    } else {
        stopTracking();
    }
}

function startTracking() {
    if (timeTracker) return;
    sendData(); // Send data immediately on play
    timeTracker = setInterval(sendData, 30000); // Then every 30 seconds
}

function stopTracking() {
    clearInterval(timeTracker);
    timeTracker = null;
    sendData(); // Send a final update when paused or stopped
}

function sendData() {
    if (!player || typeof player.getCurrentTime !== 'function' || !studentId || !currentVideoId) {
        return;
    }
    const watchedTime = (player.getCurrentTime() / 60).toFixed(2);
    // Call API without waiting for response (fire and forget)
    callApi('recordWatchData', {
        studentId: studentId,
        videoId: currentVideoId,
        watchedTime: watchedTime
    }).catch(() => { /* Errors are already logged by callApi */ });
}

// =================================================================
// EVENT LISTENERS
// =================================================================
loginBtn.addEventListener('click', handleLogin);
backToListBtn.addEventListener('click', handleBackToList);
submitQuestionBtn.addEventListener('click', handleSubmitQuestion);
window.addEventListener('beforeunload', sendData);

// =================================================================
// INITIALIZATION
// =================================================================
showView('login');
