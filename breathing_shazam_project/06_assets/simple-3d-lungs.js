// ===== מודל ריאות תלת-ממדי פשוט =====
// גרסה פשוטה יותר שלא תלויה בספריות חיצוניות מורכבות

class SimpleLungs3D {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.canvas = null;
        this.ctx = null;
        this.animationId = null;
        this.breathingPhase = 0;
        this.isBreathing = false;
        this.rotationAngle = 0;
        
        this.init();
    }

    init() {
        // יצירת canvas
        this.canvas = document.createElement('canvas');
        this.canvas.width = this.container.clientWidth;
        this.canvas.height = this.container.clientHeight;
        this.canvas.style.borderRadius = '10px';
        this.container.appendChild(this.canvas);
        
        this.ctx = this.canvas.getContext('2d');
        
        // התחלת האנימציה
        this.animate();
        
        // טיפול בשינוי גודל
        window.addEventListener('resize', () => this.onWindowResize());
    }

    drawLungs() {
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;
        
        // ניקוי canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // יצירת רקע גרדיאנט
        const gradient = this.ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, 300);
        gradient.addColorStop(0, '#0c1445');
        gradient.addColorStop(0.5, '#1a2980');
        gradient.addColorStop(1, '#26d0ce');
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // הוספת כוכבים ברקע
        this.drawStars();
        
        // שמירת המצב הנוכחי
        this.ctx.save();
        
        // הזזת הנקודה המרכזית
        this.ctx.translate(centerX, centerY);
        this.ctx.rotate(this.rotationAngle);
        
        // ציור קנה הנשימה
        this.drawTrachea();
        
        // ציור הריאות
        this.drawLung(-80, 0, 'left');
        this.drawLung(80, 0, 'right');
        
        // ציור הסימפונות
        this.drawBronchi();
        
        // שחזור המצב
        this.ctx.restore();
        
        // הוספת אפקטים
        this.drawEffects();
    }

    drawTrachea() {
        // קנה הנשימה
        this.ctx.fillStyle = '#81c784';
        this.ctx.shadowColor = 'rgba(129, 199, 132, 0.5)';
        this.ctx.shadowBlur = 10;
        
        this.ctx.beginPath();
        this.ctx.ellipse(0, -100, 15, 60, 0, 0, Math.PI * 2);
        this.ctx.fill();
        
        this.ctx.shadowBlur = 0;
    }

    drawLung(x, y, side) {
        const breathingScale = this.isBreathing ? 1 + Math.sin(this.breathingPhase) * 0.2 : 1;
        
        // צבע הריאה
        const lungColor = this.isBreathing ? 
            `hsl(${350 + Math.sin(this.breathingPhase) * 20}, 70%, ${60 + Math.sin(this.breathingPhase) * 10}%)` :
            '#ff6b6b';
        
        this.ctx.fillStyle = lungColor;
        this.ctx.shadowColor = 'rgba(255, 107, 107, 0.6)';
        this.ctx.shadowBlur = 15;
        
        // ציור הריאה
        this.ctx.save();
        this.ctx.translate(x, y);
        this.ctx.scale(breathingScale, breathingScale);
        
        // צורת ריאה מורכבת
        this.ctx.beginPath();
        this.ctx.ellipse(0, 0, 50, 80, 0, 0, Math.PI * 2);
        this.ctx.fill();
        
        // הוספת פרטים
        this.drawLungDetails(x, y, side);
        
        this.ctx.restore();
        this.ctx.shadowBlur = 0;
    }

    drawLungDetails(x, y, side) {
        // הוספת פרטים לריאה
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        
        for (let i = 0; i < 8; i++) {
            const angle = (i / 8) * Math.PI * 2;
            const radius = 30 + Math.random() * 20;
            const detailX = Math.cos(angle) * radius;
            const detailY = Math.sin(angle) * radius;
            
            this.ctx.beginPath();
            this.ctx.arc(detailX, detailY, 2 + Math.random() * 3, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }

    drawBronchi() {
        // הסימפונות הראשיים
        this.ctx.strokeStyle = '#66bb6a';
        this.ctx.lineWidth = 8;
        this.ctx.lineCap = 'round';
        
        // סימפון שמאלי
        this.ctx.beginPath();
        this.ctx.moveTo(-20, -40);
        this.ctx.quadraticCurveTo(-60, -20, -80, 20);
        this.ctx.stroke();
        
        // סימפון ימני
        this.ctx.beginPath();
        this.ctx.moveTo(20, -40);
        this.ctx.quadraticCurveTo(60, -20, 80, 20);
        this.ctx.stroke();
        
        // סימפונות משניים
        this.drawSecondaryBronchi();
    }

    drawSecondaryBronchi() {
        this.ctx.strokeStyle = '#4caf50';
        this.ctx.lineWidth = 4;
        
        // סימפונות משניים שמאליים
        for (let i = 0; i < 4; i++) {
            const startX = -60 - i * 10;
            const startY = -10 + i * 15;
            const endX = startX - 20 - Math.random() * 10;
            const endY = startY + 20 + Math.random() * 10;
            
            this.ctx.beginPath();
            this.ctx.moveTo(startX, startY);
            this.ctx.quadraticCurveTo(startX - 10, startY + 10, endX, endY);
            this.ctx.stroke();
        }
        
        // סימפונות משניים ימניים
        for (let i = 0; i < 4; i++) {
            const startX = 60 + i * 10;
            const startY = -10 + i * 15;
            const endX = startX + 20 + Math.random() * 10;
            const endY = startY + 20 + Math.random() * 10;
            
            this.ctx.beginPath();
            this.ctx.moveTo(startX, startY);
            this.ctx.quadraticCurveTo(startX + 10, startY + 10, endX, endY);
            this.ctx.stroke();
        }
    }

    drawStars() {
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        
        for (let i = 0; i < 50; i++) {
            const x = Math.random() * this.canvas.width;
            const y = Math.random() * this.canvas.height;
            const size = Math.random() * 2 + 1;
            
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }

    drawEffects() {
        if (this.isBreathing) {
            // אפקט זוהר בזמן נשימה
            const glowIntensity = Math.sin(this.breathingPhase) * 0.5 + 0.5;
            
            this.ctx.shadowColor = 'rgba(255, 107, 107, ' + glowIntensity + ')';
            this.ctx.shadowBlur = 20;
            
            // ציור מעגל זוהר
            this.ctx.beginPath();
            this.ctx.arc(this.canvas.width / 2, this.canvas.height / 2, 150, 0, Math.PI * 2);
            this.ctx.stroke();
            
            this.ctx.shadowBlur = 0;
        }
    }

    startBreathing() {
        this.isBreathing = true;
    }

    stopBreathing() {
        this.isBreathing = false;
    }

    setBreathingPhase(phase) {
        this.breathingPhase = phase;
    }

    animate() {
        this.animationId = requestAnimationFrame(() => this.animate());
        
        // עדכון זווית הסיבוב
        this.rotationAngle += 0.005;
        
        // עדכון פאזת הנשימה
        if (this.isBreathing) {
            this.breathingPhase += 0.05;
        }
        
        // ציור הריאות
        this.drawLungs();
    }

    onWindowResize() {
        this.canvas.width = this.container.clientWidth;
        this.canvas.height = this.container.clientHeight;
    }

    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }
}

// מודל ריאות מתקדם יותר
class AdvancedSimpleLungs3D extends SimpleLungs3D {
    constructor(containerId) {
        super(containerId);
        this.particles = [];
        this.bloodVessels = [];
        this.showParticles = true;
        this.showBloodVessels = true;
        
        this.initParticles();
        this.initBloodVessels();
    }

    initParticles() {
        // יצירת חלקיקים לזרימת אוויר
        for (let i = 0; i < 30; i++) {
            this.particles.push({
                x: (Math.random() - 0.5) * 200,
                y: (Math.random() - 0.5) * 200,
                vx: (Math.random() - 0.5) * 2,
                vy: (Math.random() - 0.5) * 2,
                size: Math.random() * 3 + 1,
                color: `hsl(${200 + Math.random() * 40}, 70%, ${60 + Math.random() * 20}%)`
            });
        }
    }

    initBloodVessels() {
        // יצירת כלי דם
        for (let i = 0; i < 12; i++) {
            const angle = (i / 12) * Math.PI * 2;
            const radius = 60 + Math.random() * 40;
            
            this.bloodVessels.push({
                x: Math.cos(angle) * radius,
                y: Math.sin(angle) * radius,
                length: 20 + Math.random() * 30,
                angle: angle + Math.random() * 0.5,
                width: 2 + Math.random() * 3
            });
        }
    }

    drawLungs() {
        super.drawLungs();
        
        if (this.showParticles) {
            this.drawParticles();
        }
        
        if (this.showBloodVessels) {
            this.drawBloodVessels();
        }
    }

    drawParticles() {
        // עדכון וציור חלקיקים
        this.particles.forEach(particle => {
            // עדכון מיקום
            particle.x += particle.vx;
            particle.y += particle.vy;
            
            // גבולות
            if (Math.abs(particle.x) > 100) particle.vx *= -1;
            if (Math.abs(particle.y) > 100) particle.vy *= -1;
            
            // ציור החלקיק
            this.ctx.fillStyle = particle.color;
            this.ctx.beginPath();
            this.ctx.arc(particle.x + this.canvas.width / 2, particle.y + this.canvas.height / 2, particle.size, 0, Math.PI * 2);
            this.ctx.fill();
        });
    }

    drawBloodVessels() {
        this.ctx.strokeStyle = '#e53935';
        this.ctx.lineCap = 'round';
        
        this.bloodVessels.forEach(vessel => {
            this.ctx.lineWidth = vessel.width;
            
            this.ctx.save();
            this.ctx.translate(this.canvas.width / 2, this.canvas.height / 2);
            this.ctx.rotate(this.rotationAngle);
            this.ctx.translate(vessel.x, vessel.y);
            this.ctx.rotate(vessel.angle);
            
            this.ctx.beginPath();
            this.ctx.moveTo(0, 0);
            this.ctx.lineTo(0, vessel.length);
            this.ctx.stroke();
            
            this.ctx.restore();
        });
    }

    toggleParticles() {
        this.showParticles = !this.showParticles;
    }

    toggleBloodVessels() {
        this.showBloodVessels = !this.showBloodVessels;
    }
}

// ייצוא המודלים
window.SimpleLungs3D = SimpleLungs3D;
window.AdvancedSimpleLungs3D = AdvancedSimpleLungs3D; 