// ===== שאזם נשימות - סקריפטים משותפים =====

// Audio Context for breathing detection
let audioContext;
let analyser;
let microphone;
let dataArray;
let isRecording = false;

// Breathing detection variables
let breathingRate = 0;
let breathingPattern = [];
let lastBreathTime = 0;
let breathCount = 0;

// Initialize audio context
function initAudio() {
    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048;
        dataArray = new Uint8Array(analyser.frequencyBinCount);
        
        return true;
    } catch (error) {
        console.error('Error initializing audio:', error);
        return false;
    }
}

// Start microphone recording
async function startRecording() {
    if (!audioContext) {
        if (!initAudio()) {
            showAlert('שגיאה באתחול המיקרופון', 'error');
            return false;
        }
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
            } 
        });
        
        microphone = audioContext.createMediaStreamSource(stream);
        microphone.connect(analyser);
        isRecording = true;
        
        // Start breathing detection
        detectBreathing();
        
        return true;
    } catch (error) {
        console.error('Error accessing microphone:', error);
        showAlert('לא ניתן לגשת למיקרופון', 'error');
        return false;
    }
}

// Stop recording
function stopRecording() {
    if (microphone && microphone.mediaStream) {
        microphone.mediaStream.getTracks().forEach(track => track.stop());
    }
    isRecording = false;
}

// Detect breathing patterns
function detectBreathing() {
    if (!isRecording) return;

    analyser.getByteFrequencyData(dataArray);
    
    // Calculate average volume
    const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
    
    // Detect breath (simple threshold-based detection)
    const threshold = 50;
    const now = Date.now();
    
    if (average > threshold && now - lastBreathTime > 1000) {
        breathCount++;
        lastBreathTime = now;
        breathingPattern.push({
            time: now,
            intensity: average
        });
        
        // Keep only last 10 breaths
        if (breathingPattern.length > 10) {
            breathingPattern.shift();
        }
        
        // Calculate breathing rate
        if (breathingPattern.length >= 2) {
            const timeSpan = breathingPattern[breathingPattern.length - 1].time - breathingPattern[0].time;
            breathingRate = Math.round((breathingPattern.length - 1) * 60000 / timeSpan);
        }
        
        // Trigger breath event
        onBreathDetected(average, breathingRate);
    }
    
    // Continue detection
    requestAnimationFrame(detectBreathing);
}

// Breath detected callback
function onBreathDetected(intensity, rate) {
    // Dispatch custom event
    const event = new CustomEvent('breathDetected', {
        detail: {
            intensity: intensity,
            rate: rate,
            pattern: breathingPattern,
            count: breathCount
        }
    });
    document.dispatchEvent(event);
    
    // Update UI if elements exist
    updateBreathingUI(intensity, rate);
}

// Update breathing UI elements
function updateBreathingUI(intensity, rate) {
    const rateElement = document.getElementById('breathing-rate');
    const intensityElement = document.getElementById('breathing-intensity');
    const countElement = document.getElementById('breath-count');
    
    if (rateElement) {
        rateElement.textContent = rate;
    }
    
    if (intensityElement) {
        intensityElement.textContent = Math.round(intensity);
    }
    
    if (countElement) {
        countElement.textContent = breathCount;
    }
}

// Breathing techniques
const breathingTechniques = {
    '4-7-8': {
        name: 'טכניקת 4-7-8',
        description: 'טכניקה להרגעה ושינה טובה יותר',
        inhale: 4,
        hold: 7,
        exhale: 8,
        cycles: 4
    },
    'wim-hof': {
        name: 'טכניקת ווים הוף',
        description: 'טכניקה לחיזוק המערכת החיסונית',
        inhale: 2,
        hold: 0,
        exhale: 2,
        cycles: 30
    },
    'box': {
        name: 'נשימת קופסה',
        description: 'טכניקה לריכוז ויציבות',
        inhale: 4,
        hold: 4,
        exhale: 4,
        holdEmpty: 4,
        cycles: 5
    },
    'meditation': {
        name: 'נשימת מדיטציה',
        description: 'טכניקה למדיטציה עמוקה',
        inhale: 6,
        hold: 0,
        exhale: 6,
        cycles: 10
    }
};

// Start breathing exercise
function startBreathingExercise(techniqueName) {
    const technique = breathingTechniques[techniqueName];
    if (!technique) {
        showAlert('טכניקה לא נמצאה', 'error');
        return;
    }
    
    let currentCycle = 0;
    let currentPhase = 'inhale';
    let phaseTime = 0;
    
    const exercise = setInterval(() => {
        phaseTime++;
        
        switch (currentPhase) {
            case 'inhale':
                if (phaseTime >= technique.inhale) {
                    currentPhase = 'hold';
                    phaseTime = 0;
                    onPhaseChange('hold');
                } else {
                    onPhaseChange('inhale', phaseTime, technique.inhale);
                }
                break;
                
            case 'hold':
                if (phaseTime >= technique.hold) {
                    currentPhase = 'exhale';
                    phaseTime = 0;
                    onPhaseChange('exhale');
                } else {
                    onPhaseChange('hold', phaseTime, technique.hold);
                }
                break;
                
            case 'exhale':
                if (phaseTime >= technique.exhale) {
                    if (technique.holdEmpty > 0) {
                        currentPhase = 'holdEmpty';
                        phaseTime = 0;
                        onPhaseChange('holdEmpty');
                    } else {
                        currentCycle++;
                        if (currentCycle >= technique.cycles) {
                            clearInterval(exercise);
                            onExerciseComplete();
                            return;
                        }
                        currentPhase = 'inhale';
                        phaseTime = 0;
                        onPhaseChange('inhale');
                    }
                } else {
                    onPhaseChange('exhale', phaseTime, technique.exhale);
                }
                break;
                
            case 'holdEmpty':
                if (phaseTime >= technique.holdEmpty) {
                    currentCycle++;
                    if (currentCycle >= technique.cycles) {
                        clearInterval(exercise);
                        onExerciseComplete();
                        return;
                    }
                    currentPhase = 'inhale';
                    phaseTime = 0;
                    onPhaseChange('inhale');
                } else {
                    onPhaseChange('holdEmpty', phaseTime, technique.holdEmpty);
                }
                break;
        }
    }, 1000);
    
    // Store exercise reference
    window.currentExercise = exercise;
}

// Phase change callback
function onPhaseChange(phase, currentTime = 0, totalTime = 0) {
    const event = new CustomEvent('breathingPhaseChange', {
        detail: {
            phase: phase,
            currentTime: currentTime,
            totalTime: totalTime,
            progress: totalTime > 0 ? (currentTime / totalTime) * 100 : 0
        }
    });
    document.dispatchEvent(event);
}

// Exercise complete callback
function onExerciseComplete() {
    const event = new CustomEvent('breathingExerciseComplete');
    document.dispatchEvent(event);
    showAlert('תרגיל הנשימה הושלם בהצלחה!', 'success');
}

// Stop current exercise
function stopBreathingExercise() {
    if (window.currentExercise) {
        clearInterval(window.currentExercise);
        window.currentExercise = null;
        showAlert('תרגיל הנשימה הופסק', 'info');
    }
}

// Show alert message
function showAlert(message, type = 'info') {
    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type}`;
    alertDiv.textContent = message;
    
    // Add close button
    const closeBtn = document.createElement('button');
    closeBtn.innerHTML = '&times;';
    closeBtn.className = 'alert-close';
    closeBtn.onclick = () => alertDiv.remove();
    alertDiv.appendChild(closeBtn);
    
    // Add to page
    const container = document.querySelector('.container') || document.body;
    container.insertBefore(alertDiv, container.firstChild);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        if (alertDiv.parentNode) {
            alertDiv.remove();
        }
    }, 5000);
}

// Modal functions
function showModal(id) {
    const modal = document.getElementById(id);
    if (modal) {
        modal.classList.add('show');
        document.body.style.overflow = 'hidden';
    }
}

function hideModal(id) {
    const modal = document.getElementById(id);
    if (modal) {
        modal.classList.remove('show');
        document.body.style.overflow = '';
    }
}

// Close modal when clicking outside
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('show');
        document.body.style.overflow = '';
    }
});

// Progress bar functions
function updateProgress(selector, percentage) {
    const progressBar = document.querySelector(selector);
    if (progressBar) {
        progressBar.style.width = `${percentage}%`;
    }
}

// Animate number counting
function animateNumber(element, target, duration = 1000) {
    const start = parseInt(element.textContent) || 0;
    const increment = (target - start) / (duration / 16);
    let current = start;
    
    const timer = setInterval(() => {
        current += increment;
        if (current >= target) {
            current = target;
            clearInterval(timer);
        }
        element.textContent = Math.round(current);
    }, 16);
}

// Local storage utilities
const Storage = {
    set: (key, value) => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            console.error('Error saving to localStorage:', error);
        }
    },
    
    get: (key, defaultValue = null) => {
        try {
            const item = localStorage.getItem(key);
            return item ? JSON.parse(item) : defaultValue;
        } catch (error) {
            console.error('Error reading from localStorage:', error);
            return defaultValue;
        }
    },
    
    remove: (key) => {
        try {
            localStorage.removeItem(key);
        } catch (error) {
            console.error('Error removing from localStorage:', error);
        }
    }
};

// Save breathing data
function saveBreathingData(data) {
    const history = Storage.get('breathingHistory', []);
    history.push({
        ...data,
        timestamp: Date.now()
    });
    
    // Keep only last 100 records
    if (history.length > 100) {
        history.splice(0, history.length - 100);
    }
    
    Storage.set('breathingHistory', history);
}

// Get breathing history
function getBreathingHistory() {
    return Storage.get('breathingHistory', []);
}

// Export data as JSON
function exportData() {
    const data = {
        breathingHistory: getBreathingHistory(),
        settings: Storage.get('breathingSettings', {}),
        exportDate: new Date().toISOString()
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `breathing-data-${Date.now()}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
}

// Import data from JSON
function importData(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            
            if (data.breathingHistory) {
                Storage.set('breathingHistory', data.breathingHistory);
            }
            
            if (data.settings) {
                Storage.set('breathingSettings', data.settings);
            }
            
            showAlert('הנתונים יובאו בהצלחה', 'success');
            location.reload();
        } catch (error) {
            showAlert('שגיאה בייבוא הנתונים', 'error');
        }
    };
    reader.readAsText(file);
}

// Utility functions
const Utils = {
    // Format time in seconds to MM:SS
    formatTime: (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    },
    
    // Format date
    formatDate: (date) => {
        return new Date(date).toLocaleDateString('he-IL', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    },
    
    // Debounce function
    debounce: (func, wait) => {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },
    
    // Throttle function
    throttle: (func, limit) => {
        let inThrottle;
        return function() {
            const args = arguments;
            const context = this;
            if (!inThrottle) {
                func.apply(context, args);
                inThrottle = true;
                setTimeout(() => inThrottle = false, limit);
            }
        };
    },
    
    // Generate random ID
    generateId: () => {
        return Math.random().toString(36).substr(2, 9);
    },
    
    // Deep clone object
    deepClone: (obj) => {
        return JSON.parse(JSON.stringify(obj));
    }
};

// Initialize common event listeners
document.addEventListener('DOMContentLoaded', () => {
    // Add breathing detection event listeners
    document.addEventListener('breathDetected', (e) => {
        console.log('Breath detected:', e.detail);
    });
    
    document.addEventListener('breathingPhaseChange', (e) => {
        console.log('Breathing phase:', e.detail);
    });
    
    document.addEventListener('breathingExerciseComplete', () => {
        console.log('Breathing exercise completed');
    });
    
    // Initialize tooltips
    const tooltips = document.querySelectorAll('[data-tooltip]');
    tooltips.forEach(element => {
        element.addEventListener('mouseenter', (e) => {
            const tooltip = document.createElement('div');
            tooltip.className = 'tooltip';
            tooltip.textContent = e.target.dataset.tooltip;
            document.body.appendChild(tooltip);
            
            const rect = e.target.getBoundingClientRect();
            tooltip.style.left = rect.left + (rect.width / 2) - (tooltip.offsetWidth / 2) + 'px';
            tooltip.style.top = rect.top - tooltip.offsetHeight - 10 + 'px';
        });
        
        element.addEventListener('mouseleave', () => {
            const tooltip = document.querySelector('.tooltip');
            if (tooltip) tooltip.remove();
        });
    });
});

// Export functions for use in other files
window.BreathingShazam = {
    initAudio,
    startRecording,
    stopRecording,
    startBreathingExercise,
    stopBreathingExercise,
    showAlert,
    showModal,
    hideModal,
    updateProgress,
    animateNumber,
    saveBreathingData,
    getBreathingHistory,
    exportData,
    importData,
    Storage,
    Utils,
    breathingTechniques
}; 