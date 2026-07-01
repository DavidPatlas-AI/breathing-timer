// ===== יצירת מודל ריאות מתקדם פרוגרמטית =====
// אלטרנטיבה ליצירת מודל ריאות מקצועי ללא צורך בקובץ חיצוני

class AdvancedLungsModel {
    constructor(scene) {
        this.scene = scene;
        this.lungsGroup = new THREE.Group();
        this.createAdvancedLungs();
    }

    createAdvancedLungs() {
        // יצירת ריאה שמאלית מתקדמת
        this.createLung(-1.2, 0, 0, 'left');
        
        // יצירת ריאה ימנית מתקדמת
        this.createLung(1.2, 0, 0, 'right');
        
        // יצירת קנה הנשימה מתקדם
        this.createAdvancedTrachea();
        
        // יצירת סימפונות מתקדמים
        this.createAdvancedBronchi();
        
        // יצירת כלי דם מתקדמים
        this.createAdvancedBloodVessels();
        
        // יצירת רקמות נוספות
        this.createLungTissue();
        
        this.scene.add(this.lungsGroup);
    }

    createLung(x, y, z, side) {
        // יצירת גיאומטריה מורכבת לריאה
        const lungGeometry = this.createLungGeometry();
        const lungMaterial = this.createLungMaterial();
        
        const lung = new THREE.Mesh(lungGeometry, lungMaterial);
        lung.position.set(x, y, z);
        lung.scale.set(0.7, 1.2, 1);
        
        // הוספת פרטים נוספים
        this.addLungDetails(lung, side);
        
        this.lungsGroup.add(lung);
        return lung;
    }

    createLungGeometry() {
        // יצירת גיאומטריה מורכבת יותר
        const geometry = new THREE.SphereGeometry(1, 64, 64);
        
        // עיוות הגיאומטריה לצורת ריאה יותר מציאותית
        const positions = geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
            const x = positions.getX(i);
            const y = positions.getY(i);
            const z = positions.getZ(i);
            
            // עיוות נוסף לצורת ריאה
            const distance = Math.sqrt(x * x + y * y + z * z);
            const scale = 1 + Math.sin(y * 4) * 0.15 + Math.sin(z * 3) * 0.1;
            
            positions.setXYZ(i, x * scale, y * scale, z * scale);
        }
        
        geometry.computeVertexNormals();
        return geometry;
    }

    createLungMaterial() {
        // יצירת טקסטורה פרוגרמטית
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        
        // רקע בסיסי
        ctx.fillStyle = '#ff6b6b';
        ctx.fillRect(0, 0, 512, 512);
        
        // הוספת דפוסי רקמה
        for (let i = 0; i < 2000; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 512;
            const size = Math.random() * 4 + 1;
            const opacity = Math.random() * 0.4 + 0.1;
            
            ctx.globalAlpha = opacity;
            ctx.fillStyle = `hsl(${Math.random() * 30 + 350}, 70%, ${Math.random() * 20 + 60}%)`;
            ctx.beginPath();
            ctx.arc(x, y, size, 0, Math.PI * 2);
            ctx.fill();
        }
        
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(2, 2);
        
        return new THREE.MeshPhongMaterial({
            color: 0xff6b6b,
            map: texture,
            transparent: true,
            opacity: 0.8,
            shininess: 50,
            specular: 0x444444
        });
    }

    addLungDetails(lung, side) {
        // הוספת פרטים נוספים לריאה
        const detailGeometry = new THREE.SphereGeometry(0.1, 8, 8);
        const detailMaterial = new THREE.MeshPhongMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.3
        });
        
        for (let i = 0; i < 12; i++) {
            const detail = new THREE.Mesh(detailGeometry, detailMaterial);
            const angle = (i / 12) * Math.PI * 2;
            const radius = 0.8 + Math.random() * 0.3;
            
            detail.position.set(
                Math.cos(angle) * radius,
                Math.sin(angle) * radius,
                (Math.random() - 0.5) * 0.5
            );
            
            lung.add(detail);
        }
    }

    createAdvancedTrachea() {
        // קנה הנשימה עם פרטים נוספים
        const tracheaGeometry = new THREE.CylinderGeometry(0.2, 0.2, 2, 16);
        const tracheaMaterial = new THREE.MeshPhongMaterial({
            color: 0x81c784,
            shininess: 100,
            transparent: true,
            opacity: 0.9
        });
        
        const trachea = new THREE.Mesh(tracheaGeometry, tracheaMaterial);
        trachea.position.set(0, 1.5, 0);
        
        // הוספת טבעות לקנה הנשימה
        for (let i = 0; i < 8; i++) {
            const ringGeometry = new THREE.TorusGeometry(0.22, 0.02, 8, 16);
            const ringMaterial = new THREE.MeshPhongMaterial({
                color: 0x66bb6a,
                shininess: 80
            });
            
            const ring = new THREE.Mesh(ringGeometry, ringMaterial);
            ring.position.set(0, 1.5 - i * 0.25, 0);
            ring.rotation.x = Math.PI / 2;
            
            this.lungsGroup.add(ring);
        }
        
        this.lungsGroup.add(trachea);
    }

    createAdvancedBronchi() {
        // סימפונות ראשיים
        const bronchiMaterial = new THREE.MeshPhongMaterial({
            color: 0x81c784,
            shininess: 80
        });
        
        // סימפון שמאלי
        const leftBronchus = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.1, 1.2, 12),
            bronchiMaterial
        );
        leftBronchus.position.set(-0.6, 0.7, 0);
        leftBronchus.rotation.z = Math.PI / 6;
        this.lungsGroup.add(leftBronchus);
        
        // סימפון ימני
        const rightBronchus = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.1, 1.2, 12),
            bronchiMaterial
        );
        rightBronchus.position.set(0.6, 0.7, 0);
        rightBronchus.rotation.z = -Math.PI / 6;
        this.lungsGroup.add(rightBronchus);
        
        // סימפונות משניים
        this.createSecondaryBronchi();
    }

    createSecondaryBronchi() {
        const bronchiMaterial = new THREE.MeshPhongMaterial({
            color: 0x66bb6a,
            shininess: 60
        });
        
        // סימפונות משניים שמאליים
        for (let i = 0; i < 6; i++) {
            const angle = Math.PI / 4 + i * Math.PI / 12;
            const length = 0.6 + Math.random() * 0.3;
            const radius = 0.06 - i * 0.01;
            
            const bronchus = new THREE.Mesh(
                new THREE.CylinderGeometry(radius, radius * 0.8, length, 8),
                bronchiMaterial
            );
            
            bronchus.position.set(
                -0.6 - Math.sin(angle) * 0.4,
                0.3 - Math.cos(angle) * 0.4,
                0
            );
            bronchus.rotation.z = angle;
            
            this.lungsGroup.add(bronchus);
        }
        
        // סימפונות משניים ימניים
        for (let i = 0; i < 6; i++) {
            const angle = Math.PI / 4 + i * Math.PI / 12;
            const length = 0.6 + Math.random() * 0.3;
            const radius = 0.06 - i * 0.01;
            
            const bronchus = new THREE.Mesh(
                new THREE.CylinderGeometry(radius, radius * 0.8, length, 8),
                bronchiMaterial
            );
            
            bronchus.position.set(
                0.6 + Math.sin(angle) * 0.4,
                0.3 - Math.cos(angle) * 0.4,
                0
            );
            bronchus.rotation.z = -angle;
            
            this.lungsGroup.add(bronchus);
        }
    }

    createAdvancedBloodVessels() {
        // עורקים (אדומים)
        const arteryMaterial = new THREE.MeshPhongMaterial({
            color: 0xe53935,
            shininess: 60
        });
        
        // ורידים (כחולים)
        const veinMaterial = new THREE.MeshPhongMaterial({
            color: 0x2196f3,
            shininess: 60
        });
        
        // יצירת כלי דם סביב הריאות
        for (let i = 0; i < 16; i++) {
            const angle = i * Math.PI / 8;
            const isArtery = i % 2 === 0;
            const material = isArtery ? arteryMaterial : veinMaterial;
            const radius = 0.02 + Math.random() * 0.01;
            const length = 1.2 + Math.random() * 0.4;
            
            const vessel = new THREE.Mesh(
                new THREE.CylinderGeometry(radius, radius, length, 6),
                material
            );
            
            vessel.position.set(
                Math.cos(angle) * 0.8,
                -0.3,
                Math.sin(angle) * 0.8
            );
            vessel.rotation.x = Math.PI / 2;
            vessel.rotation.z = angle;
            
            this.lungsGroup.add(vessel);
        }
    }

    createLungTissue() {
        // הוספת רקמות נוספות
        const tissueGeometry = new THREE.SphereGeometry(0.05, 6, 6);
        const tissueMaterial = new THREE.MeshPhongMaterial({
            color: 0xff9999,
            transparent: true,
            opacity: 0.4
        });
        
        for (let i = 0; i < 20; i++) {
            const tissue = new THREE.Mesh(tissueGeometry, tissueMaterial);
            
            tissue.position.set(
                (Math.random() - 0.5) * 2.4,
                (Math.random() - 0.5) * 2,
                (Math.random() - 0.5) * 1
            );
            
            this.lungsGroup.add(tissue);
        }
    }

    getGroup() {
        return this.lungsGroup;
    }
}

// ייצוא המודל
window.AdvancedLungsModel = AdvancedLungsModel; 