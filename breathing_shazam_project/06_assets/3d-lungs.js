// ===== מודל ריאות תלת-ממדי מתקדם =====
// שימוש ב-Three.js ליצירת מודל ריאות מציאותי ויפה

class Lungs3D {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.lungs = null;
        this.animationId = null;
        this.breathingPhase = 0;
        this.isBreathing = false;
        
        this.init();
    }

    init() {
        // יצירת הסצנה
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0c1445);

        // יצירת המצלמה
        this.camera = new THREE.PerspectiveCamera(
            75,
            this.container.clientWidth / this.container.clientHeight,
            0.1,
            1000
        );
        this.camera.position.set(0, 0, 5);

        // יצירת הרנדרר
        this.renderer = new THREE.WebGLRenderer({ 
            antialias: true,
            alpha: true 
        });
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.container.appendChild(this.renderer.domElement);

        // הוספת תאורה
        this.setupLighting();

        // יצירת הריאות
        this.createLungs();

        // הוספת אפקטים
        this.addEffects();

        // התחלת האנימציה
        this.animate();

        // טיפול בשינוי גודל
        window.addEventListener('resize', () => this.onWindowResize());
    }

    setupLighting() {
        // תאורה ראשית
        const ambientLight = new THREE.AmbientLight(0x404040, 0.6);
        this.scene.add(ambientLight);

        // תאורה כיוונית
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(5, 5, 5);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        this.scene.add(directionalLight);

        // תאורה נקודתית
        const pointLight = new THREE.PointLight(0xff6b6b, 1, 100);
        pointLight.position.set(-2, 2, 2);
        this.scene.add(pointLight);

        // תאורה נוספת
        const pointLight2 = new THREE.PointLight(0x64b5f6, 0.8, 100);
        pointLight2.position.set(2, -2, 2);
        this.scene.add(pointLight2);
    }

    createLungs() {
        // יצירת קבוצה לריאות
        this.lungs = new THREE.Group();

        // יצירת ריאה שמאלית
        const leftLungGeometry = this.createLungGeometry();
        const leftLungMaterial = this.createLungMaterial();
        const leftLung = new THREE.Mesh(leftLungGeometry, leftLungMaterial);
        leftLung.position.set(-1.2, 0, 0);
        leftLung.castShadow = true;
        leftLung.receiveShadow = true;
        this.lungs.add(leftLung);

        // יצירת ריאה ימנית
        const rightLungGeometry = this.createLungGeometry();
        const rightLungMaterial = this.createLungMaterial();
        const rightLung = new THREE.Mesh(rightLungGeometry, rightLungMaterial);
        rightLung.position.set(1.2, 0, 0);
        rightLung.castShadow = true;
        rightLung.receiveShadow = true;
        this.lungs.add(rightLung);

        // יצירת קנה הנשימה
        const tracheaGeometry = new THREE.CylinderGeometry(0.3, 0.3, 2, 8);
        const tracheaMaterial = new THREE.MeshPhongMaterial({
            color: 0x81c784,
            transparent: true,
            opacity: 0.8,
            shininess: 100
        });
        const trachea = new THREE.Mesh(tracheaGeometry, tracheaMaterial);
        trachea.position.set(0, 1.5, 0);
        trachea.castShadow = true;
        this.lungs.add(trachea);

        // יצירת הסימפונות
        this.createBronchi();

        // הוספת הריאות לסצנה
        this.scene.add(this.lungs);

        // הוספת רקע כוכבים
        this.addStarField();
    }

    createLungGeometry() {
        // יצירת גיאומטריה מורכבת לריאה
        const geometry = new THREE.SphereGeometry(1, 32, 32);
        
        // עיוות הגיאומטריה ליצירת צורת ריאה
        const positions = geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
            const x = positions.getX(i);
            const y = positions.getY(i);
            const z = positions.getZ(i);
            
            // עיוות לצורת ריאה
            const distance = Math.sqrt(x * x + y * y + z * z);
            const scale = 1 + Math.sin(y * 3) * 0.2 + Math.sin(z * 2) * 0.1;
            
            positions.setXYZ(i, x * scale, y * scale, z * scale);
        }
        
        geometry.computeVertexNormals();
        return geometry;
    }

    createLungMaterial() {
        // יצירת חומר מתקדם לריאה
        const material = new THREE.MeshPhongMaterial({
            color: 0xff6b6b,
            transparent: true,
            opacity: 0.9,
            shininess: 50,
            specular: 0x444444
        });

        // הוספת טקסטורה
        const textureLoader = new THREE.TextureLoader();
        
        // טקסטורת רקמה
        const tissueTexture = this.createTissueTexture();
        material.map = tissueTexture;
        
        // טקסטורת נורמל
        const normalTexture = this.createNormalTexture();
        material.normalMap = normalTexture;
        material.normalScale.set(0.5, 0.5);

        return material;
    }

    createTissueTexture() {
        // יצירת טקסטורת רקמה פרוגרמטית
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        // רקע בסיסי
        ctx.fillStyle = '#ff6b6b';
        ctx.fillRect(0, 0, 512, 512);

        // הוספת דפוסי רקמה
        for (let i = 0; i < 1000; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 512;
            const size = Math.random() * 3 + 1;
            const opacity = Math.random() * 0.3 + 0.1;

            ctx.globalAlpha = opacity;
            ctx.fillStyle = `hsl(${Math.random() * 20 + 350}, 70%, ${Math.random() * 20 + 60}%)`;
            ctx.beginPath();
            ctx.arc(x, y, size, 0, Math.PI * 2);
            ctx.fill();
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(2, 2);
        
        return texture;
    }

    createNormalTexture() {
        // יצירת טקסטורת נורמל
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');

        const imageData = ctx.createImageData(256, 256);
        const data = imageData.data;

        for (let i = 0; i < data.length; i += 4) {
            const x = (i / 4) % 256;
            const y = Math.floor((i / 4) / 256);
            
            const noise = this.simplexNoise(x * 0.02, y * 0.02);
            
            data[i] = 128 + noise * 127;     // R
            data[i + 1] = 128 + noise * 127; // G
            data[i + 2] = 255;               // B
            data[i + 3] = 255;               // A
        }

        ctx.putImageData(imageData, 0, 0);
        
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(1, 1);
        
        return texture;
    }

    simplexNoise(x, y) {
        // פונקציית רעש פשוטה
        return Math.sin(x * 10) * Math.cos(y * 10) * 0.5;
    }

    createBronchi() {
        // יצירת הסימפונות הראשיים
        const bronchiGeometry = new THREE.CylinderGeometry(0.15, 0.1, 1.5, 8);
        const bronchiMaterial = new THREE.MeshPhongMaterial({
            color: 0x81c784,
            transparent: true,
            opacity: 0.8
        });

        // סימפון שמאלי
        const leftBronchus = new THREE.Mesh(bronchiGeometry, bronchiMaterial);
        leftBronchus.position.set(-0.8, 0.5, 0);
        leftBronchus.rotation.z = -0.3;
        leftBronchus.castShadow = true;
        this.lungs.add(leftBronchus);

        // סימפון ימני
        const rightBronchus = new THREE.Mesh(bronchiGeometry, bronchiMaterial);
        rightBronchus.position.set(0.8, 0.5, 0);
        rightBronchus.rotation.z = 0.3;
        rightBronchus.castShadow = true;
        this.lungs.add(rightBronchus);

        // יצירת סימפונות משניים
        this.createSecondaryBronchi();
    }

    createSecondaryBronchi() {
        // יצירת סימפונות משניים
        for (let i = 0; i < 6; i++) {
            const geometry = new THREE.CylinderGeometry(0.08, 0.05, 0.8, 6);
            const material = new THREE.MeshPhongMaterial({
                color: 0x66bb6a,
                transparent: true,
                opacity: 0.7
            });

            const bronchus = new THREE.Mesh(geometry, material);
            
            // מיקום אקראי בתוך הריאות
            const angle = (i / 6) * Math.PI * 2;
            const radius = 0.6 + Math.random() * 0.4;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            
            bronchus.position.set(x, y, 0);
            bronchus.rotation.z = Math.random() * Math.PI;
            bronchus.castShadow = true;
            
            this.lungs.add(bronchus);
        }
    }

    addStarField() {
        // הוספת שדה כוכבים ברקע
        const starsGeometry = new THREE.BufferGeometry();
        const starsMaterial = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.1,
            transparent: true,
            opacity: 0.8
        });

        const starsVertices = [];
        for (let i = 0; i < 1000; i++) {
            const x = (Math.random() - 0.5) * 20;
            const y = (Math.random() - 0.5) * 20;
            const z = (Math.random() - 0.5) * 20;
            starsVertices.push(x, y, z);
        }

        starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starsVertices, 3));
        const stars = new THREE.Points(starsGeometry, starsMaterial);
        this.scene.add(stars);
    }

    addEffects() {
        // הוספת אפקטים ויזואליים
        const composer = new THREE.EffectComposer(this.renderer);
        
        // Render pass
        const renderPass = new THREE.RenderPass(this.scene, this.camera);
        composer.addPass(renderPass);
        
        // Bloom effect
        const bloomPass = new THREE.UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            0.5,  // intensity
            0.4,  // radius
            0.85  // threshold
        );
        composer.addPass(bloomPass);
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

        // סיבוב עדין של הריאות
        if (this.lungs) {
            this.lungs.rotation.y += 0.005;
            
            // אנימציית נשימה
            if (this.isBreathing) {
                const scale = 1 + Math.sin(this.breathingPhase) * 0.2;
                this.lungs.children.forEach((child, index) => {
                    if (index < 2) { // רק הריאות הראשיות
                        child.scale.set(scale, scale, scale);
                    }
                });
                this.breathingPhase += 0.05;
            }
        }

        // אנימציית תאורה
        const time = Date.now() * 0.001;
        this.scene.children.forEach(child => {
            if (child.type === 'PointLight') {
                child.intensity = 0.8 + Math.sin(time) * 0.2;
            }
        });

        this.renderer.render(this.scene, this.camera);
    }

    onWindowResize() {
        this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    }

    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
        if (this.renderer) {
            this.renderer.dispose();
        }
    }
}

// יצירת מודל ריאות מתקדם עם אפקטים נוספים
class AdvancedLungs3D extends Lungs3D {
    constructor(containerId) {
        super(containerId);
        this.addParticleSystem();
        this.addBloodVessels();
    }

    addParticleSystem() {
        // מערכת חלקיקים לזרימת אוויר
        const particleCount = 200;
        const particles = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const colors = new Float32Array(particleCount * 3);

        for (let i = 0; i < particleCount; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 4;
            positions[i * 3 + 1] = (Math.random() - 0.5) * 4;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 4;

            colors[i * 3] = 0.5 + Math.random() * 0.5;
            colors[i * 3 + 1] = 0.3 + Math.random() * 0.3;
            colors[i * 3 + 2] = 0.8 + Math.random() * 0.2;
        }

        particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particles.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const particleMaterial = new THREE.PointsMaterial({
            size: 0.05,
            vertexColors: true,
            transparent: true,
            opacity: 0.6
        });

        this.particleSystem = new THREE.Points(particles, particleMaterial);
        this.scene.add(this.particleSystem);
    }

    addBloodVessels() {
        // הוספת כלי דם
        const vesselGeometry = new THREE.CylinderGeometry(0.02, 0.02, 1, 6);
        const vesselMaterial = new THREE.MeshPhongMaterial({
            color: 0xe53935,
            transparent: true,
            opacity: 0.7
        });

        for (let i = 0; i < 8; i++) {
            const vessel = new THREE.Mesh(vesselGeometry, vesselMaterial);
            const angle = (i / 8) * Math.PI * 2;
            const radius = 0.8;
            
            vessel.position.set(
                Math.cos(angle) * radius,
                Math.sin(angle) * radius,
                0
            );
            vessel.rotation.z = angle;
            
            this.lungs.add(vessel);
        }
    }

    animate() {
        super.animate();
        
        // אנימציית חלקיקים
        if (this.particleSystem) {
            const positions = this.particleSystem.geometry.attributes.position.array;
            for (let i = 0; i < positions.length; i += 3) {
                positions[i + 1] += 0.01;
                if (positions[i + 1] > 2) {
                    positions[i + 1] = -2;
                }
            }
            this.particleSystem.geometry.attributes.position.needsUpdate = true;
        }
    }
}

// ייצוא המודלים
window.Lungs3D = Lungs3D;
window.AdvancedLungs3D = AdvancedLungs3D; 