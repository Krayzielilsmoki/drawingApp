// Drawing App for R1 Device
// A simple drawing app for children with colors, sounds, and camera integration

// Check if running as R1 plugin
if (typeof PluginMessageHandler !== 'undefined') {
  console.log('Running as R1 Creation');
} else {
  console.log('Running in browser mode');
}

// ===========================================
// Drawing App State
// ===========================================
class DrawingApp {
  constructor() {
    this.canvas = document.getElementById('drawing-canvas');
    this.backgroundCanvas = document.getElementById('background-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.bgCtx = this.backgroundCanvas.getContext('2d');
    
    // Set canvas dimensions to match viewport
    this.canvas.width = 240;
    this.canvas.height = 282;
    this.backgroundCanvas.width = 240;
    this.backgroundCanvas.height = 282;
    
    // Drawing state
    this.isDrawing = false;
    this.currentColor = '#FF0000';
    this.brushSize = 8;
    this.isEraser = false;
    this.isMuted = false;
    this.currentSound = 'cat';
    
    // Sound picker state
    this.soundPickerExpanded = false;
    
    // Infinite canvas state
    this.canvasOffsetY = 0;
    this.virtualCanvasHeight = 2820; // 10x screen height for infinite canvas
    this.virtualCanvas = document.createElement('canvas');
    this.virtualCanvas.width = 240;
    this.virtualCanvas.height = this.virtualCanvasHeight;
    this.virtualCtx = this.virtualCanvas.getContext('2d');
    this.virtualCtx.fillStyle = '#fff';
    this.virtualCtx.fillRect(0, 0, 240, this.virtualCanvasHeight);
    
    // Background image state
    this.backgroundImage = null;
    this.backgroundOffsetY = 0;
    
    // Color picker state
    this.colorPickerExpanded = false;
    this.isHoldingColorPicker = false;
    this.touchEventActive = false;
    
    // Camera state
    this.cameraClickCount = 0;
    this.cameraClickTimer = null;
    
    // Audio system
    this.audioContext = null;
    this.initAudioSystem();
    
    this.init();
  }
  
  init() {
    this.setupEventListeners();
    this.updateCurrentColorDisplay();
    this.updateCurrentSoundDisplay();
    this.redrawCanvas();
  }
  
  initAudioSystem() {
    try {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      console.log('Web Audio API not supported');
      this.audioContext = null;
    }
  }
  
  createTone(frequency, duration, type = 'sine') {
    if (!this.audioContext || this.isMuted) return;
    
    const oscillator = this.audioContext.createOscillator();
    const gainNode = this.audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(this.audioContext.destination);
    
    oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
    oscillator.type = type;
    
    gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);
    
    oscillator.start(this.audioContext.currentTime);
    oscillator.stop(this.audioContext.currentTime + duration);
  }
  
  createNoise(duration, filterFreq = 1000) {
    if (!this.audioContext || this.isMuted) return;
    
    const bufferSize = this.audioContext.sampleRate * duration;
    const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
    const output = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    
    const whiteNoise = this.audioContext.createBufferSource();
    whiteNoise.buffer = buffer;
    
    const filter = this.audioContext.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, this.audioContext.currentTime);
    
    const gainNode = this.audioContext.createGain();
    gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);
    
    whiteNoise.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.audioContext.destination);
    
    whiteNoise.start(this.audioContext.currentTime);
  }
  
  setupEventListeners() {
    // Touch events for drawing
    this.canvas.addEventListener('touchstart', this.startDrawing.bind(this));
    this.canvas.addEventListener('touchmove', this.draw.bind(this));
    this.canvas.addEventListener('touchend', this.stopDrawing.bind(this));
    
    // Mouse events for browser testing
    this.canvas.addEventListener('mousedown', this.startDrawing.bind(this));
    this.canvas.addEventListener('mousemove', this.draw.bind(this));
    this.canvas.addEventListener('mouseup', this.stopDrawing.bind(this));
    this.canvas.addEventListener('mouseleave', this.stopDrawing.bind(this));
    
    // Color picker events with hold detection
    const currentColor = document.getElementById('current-color');
    currentColor.addEventListener('click', this.handleColorPickerClick.bind(this));
    currentColor.addEventListener('touchstart', this.handleColorPickerTouchStart.bind(this));
    currentColor.addEventListener('touchend', this.handleColorPickerTouchEnd.bind(this));
    currentColor.addEventListener('mousedown', this.handleColorPickerMouseDown.bind(this));
    currentColor.addEventListener('mouseup', this.handleColorPickerMouseUp.bind(this));
    
    // Color selection events (Updated to be bulletproof)
    document.querySelectorAll('.color-option').forEach(option => {
      option.addEventListener('click', (e) => this.selectColor(option.dataset.color));
      option.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.selectColor(option.dataset.color);
      });
    });

    // Sound selection events (Updated to fix the emoji bug)
    document.querySelectorAll('.sound-option').forEach(option => {
      option.addEventListener('click', (e) => this.selectSound(option.dataset.sound));
      option.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.selectSound(option.dataset.sound);
      });
    });
    
    // Eraser button
    const eraserBtn = document.getElementById('eraser-btn');
    eraserBtn.addEventListener('click', this.toggleEraser.bind(this));
    eraserBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.toggleEraser();
    });
    
    // Sound picker events
    const currentSound = document.getElementById('current-sound');
    currentSound.addEventListener('click', this.toggleSoundPicker.bind(this));
    currentSound.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.toggleSoundPicker();
    });
    
    // Camera button (double-tap)
    const cameraBtn = document.getElementById('camera-btn');
    cameraBtn.addEventListener('click', this.handleCameraClick.bind(this));
    cameraBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.handleCameraClick();
    });
  }
  
  startDrawing(e) {
    e.preventDefault();
    this.isDrawing = true;
    
    const rect = this.canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    
    this.lastX = x;
    this.lastY = y;
    
    // Play the selected animal sound on initial touch only
    if (this.isEraser) {
      // Play eraser sound when using eraser
      this.playEraserSound();
    } else {
      // Play selected animal sound when drawing
      this.playSelectedSound();
    }
    
    // Draw a dot at the starting point
    this.drawDot(x, y);
  }
  
  draw(e) {
    if (!this.isDrawing) return;
    e.preventDefault();
    
    const rect = this.canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    
    this.drawLine(this.lastX, this.lastY, x, y);
    
    this.lastX = x;
    this.lastY = y;
  }
  
  stopDrawing(e) {
    if (!this.isDrawing) return;
    e.preventDefault();
    this.isDrawing = false;
    
    // Check for achievement after drawing
    setTimeout(() => this.checkAchievement(), 100);
  }
  
  drawDot(x, y) {
    const virtualY = y + this.canvasOffsetY;
    
    // Draw on virtual canvas
    this.virtualCtx.save();
    if (this.isEraser) {
      this.virtualCtx.globalCompositeOperation = 'destination-out';
    } else {
      this.virtualCtx.globalCompositeOperation = 'source-over';
      this.virtualCtx.fillStyle = this.currentColor;
    }
    
    this.virtualCtx.beginPath();
    this.virtualCtx.arc(x, virtualY, this.brushSize / 2, 0, Math.PI * 2);
    this.virtualCtx.fill();
    this.virtualCtx.restore();
    
    this.redrawCanvas();
  }
  
  drawLine(x1, y1, x2, y2) {
    const virtualY1 = y1 + this.canvasOffsetY;
    const virtualY2 = y2 + this.canvasOffsetY;
    
    // Draw on virtual canvas
    this.virtualCtx.save();
    if (this.isEraser) {
      this.virtualCtx.globalCompositeOperation = 'destination-out';
    } else {
      this.virtualCtx.globalCompositeOperation = 'source-over';
      this.virtualCtx.strokeStyle = this.currentColor;
    }
    
    this.virtualCtx.lineWidth = this.brushSize;
    this.virtualCtx.lineCap = 'round';
    this.virtualCtx.lineJoin = 'round';
    
    this.virtualCtx.beginPath();
    this.virtualCtx.moveTo(x1, virtualY1);
    this.virtualCtx.lineTo(x2, virtualY2);
    this.virtualCtx.stroke();
    this.virtualCtx.restore();
    
    this.redrawCanvas();
  }
  
  redrawCanvas() {
    // Clear the visible canvas
    this.ctx.clearRect(0, 0, 240, 282);
    
    // Draw background image if present
    if (this.backgroundImage) {
      const bgY = -this.backgroundOffsetY;
      this.ctx.drawImage(this.backgroundImage, 0, bgY);
    }
    
    // Draw the visible portion of the virtual canvas
    this.ctx.drawImage(
      this.virtualCanvas,
      0, this.canvasOffsetY, 240, 282,
      0, 0, 240, 282
    );
  }
  
  selectColor(color) {
    console.log('Selecting color:', color);
    
    // Update the current color
    this.currentColor = color;
    this.isEraser = false;
    
    // Update visual displays
    this.updateCurrentColorDisplay();
    this.updateEraserButton();
    
    // Play sound effect
    this.playColorSound();
    
    // Hide the color picker after selection
    this.hideColorPicker();
    
    console.log('Color selected successfully:', this.currentColor);
  }
  
  updateCurrentColorDisplay() {
    const currentColorEl = document.getElementById('current-color');
    if (currentColorEl) {
      currentColorEl.style.backgroundColor = this.currentColor;
      console.log('Updated current color display to:', this.currentColor);
    }
  }
  
  toggleEraser() {
    this.isEraser = !this.isEraser;
    this.updateEraserButton();
    // Eraser sound will play when actually drawing/erasing in startDrawing()
  }
  
  updateEraserButton() {
    const eraserBtn = document.getElementById('eraser-btn');
    if (this.isEraser) {
      eraserBtn.classList.add('active');
    } else {
      eraserBtn.classList.remove('active');
    }
  }
  
  toggleColorPicker() {
    this.colorPickerExpanded = !this.colorPickerExpanded;
    const palette = document.getElementById('color-palette');
    if (this.colorPickerExpanded) {
      palette.classList.remove('hidden');
    } else {
      palette.classList.add('hidden');
    }
  }
  
  hideColorPicker() {
    this.colorPickerExpanded = false;
    document.getElementById('color-palette').classList.add('hidden');
  }
  
  toggleSoundPicker() {
    this.soundPickerExpanded = !this.soundPickerExpanded;
    const palette = document.getElementById('sound-palette');
    if (this.soundPickerExpanded) {
      palette.classList.remove('hidden');
    } else {
      palette.classList.add('hidden');
    }
  }
  
  hideSoundPicker() {
    this.soundPickerExpanded = false;
    document.getElementById('sound-palette').classList.add('hidden');
  }
  
  selectSound(sound) {
    console.log('Selecting sound:', sound);
    
    if (sound === 'mute') {
      this.isMuted = !this.isMuted;
      console.log('Mute toggled:', this.isMuted);
    } else {
      this.currentSound = sound;
      this.isMuted = false;
      console.log('Sound selected:', this.currentSound);
    }
    
    this.updateCurrentSoundDisplay();
    this.hideSoundPicker();
    
    // Play the selected sound as preview (except mute)
    if (sound !== 'mute') {
      this.playSelectedSound();
    }
  }
  
  updateCurrentSoundDisplay() {
    const currentSoundEl = document.getElementById('current-sound');
    if (currentSoundEl) {
      const soundIcons = {
        'cat': '🐱',
        'dog': '🐶', 
        'cow': '🐄',
        'chicken': '🐔',
        'pig': '🐷',
        'donkey': '🫏',
        'horse': '🐴',
        'monkey': '🐵',
        'pencil': '✏️'
      };
      
      if (this.isMuted) {
        currentSoundEl.textContent = '🔇';
      } else {
        currentSoundEl.textContent = soundIcons[this.currentSound] || '🐱';
      }
      
      console.log('Updated sound display to:', currentSoundEl.textContent);
    }
  }
  
  playSelectedSound() {
    if (this.isMuted) return;
    
    const soundMethods = {
      'cat': () => this.playCatSound(),
      'dog': () => this.playDogSound(),
      'cow': () => this.playCowSound(),
      'chicken': () => this.playChickenSound(),
      'pig': () => this.playPigSound(),
      'donkey': () => this.playDonkeySound(),
      'horse': () => this.playHorseSound(),
      'monkey': () => this.playMonkeySound(),
      'pencil': () => this.playPencilSound()
    };
    
    const soundMethod = soundMethods[this.currentSound];
    if (soundMethod) {
      // Resume audio context if needed
      if (this.audioContext && this.audioContext.state === 'suspended') {
        this.audioContext.resume().then(() => {
          soundMethod();
        }).catch(e => {
          console.log('Failed to resume audio context:', e);
        });
      } else {
        soundMethod();
      }
    }
  }
  
  handleCameraClick() {
    this.cameraClickCount++;
    
    if (this.cameraClickTimer) {
      clearTimeout(this.cameraClickTimer);
    }
    
    if (this.cameraClickCount === 2) {
      // Double tap detected
      this.activateCamera();
      this.cameraClickCount = 0;
    } else {
      // Wait for potential second tap
      this.cameraClickTimer = setTimeout(() => {
        this.cameraClickCount = 0;
      }, 300);
    }
  }
  
  activateCamera() {
    console.log('Camera activated');
    
    // Check if getUserMedia is supported
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      console.log('Camera not supported');
      return;
    }
    
    // Create camera interface
    this.showCameraInterface();
  }
  
  showCameraInterface() {
    // Create camera overlay
    const cameraOverlay = document.createElement('div');
    cameraOverlay.id = 'camera-overlay';
    cameraOverlay.className = 'camera-overlay';
    
    cameraOverlay.innerHTML = `
      <video id="camera-video" class="camera-video" autoplay playsinline></video>
      <div class="camera-controls">
        <button id="capture-btn" class="capture-button">📸</button>
        <button id="cancel-btn" class="cancel-button">❌</button>
      </div>
    `;
    
    document.getElementById('app').appendChild(cameraOverlay);
    
    // Start camera stream
    this.startCameraStream();
    
    // Setup camera controls
    document.getElementById('capture-btn').addEventListener('click', this.capturePhoto.bind(this));
    document.getElementById('cancel-btn').addEventListener('click', this.closeCameraInterface.bind(this));
  }
  
  async startCameraStream() {
    try {
      const video = document.getElementById('camera-video');
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'environment', // Use back camera if available
          width: { ideal: 240 },
          height: { ideal: 282 }
        } 
      });
      
      video.srcObject = stream;
      this.cameraStream = stream;
    } catch (error) {
      console.error('Error accessing camera:', error);
      this.closeCameraInterface();
    }
  }
  
  capturePhoto() {
    const video = document.getElementById('camera-video');
    if (!video || video.videoWidth === 0) {
      console.log('Camera not ready');
      return;
    }
    
    // Create a temporary canvas to capture the photo
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 240;
    tempCanvas.height = 282;
    const tempCtx = tempCanvas.getContext('2d');
    
    // Draw the video frame to canvas
    tempCtx.drawImage(video, 0, 0, 240, 282);
    
    // Create image from canvas
    const imageData = tempCanvas.toDataURL('image/png');
    const img = new Image();
    
    img.onload = () => {
      // Set as background image
      this.backgroundImage = img;
      this.backgroundOffsetY = this.canvasOffsetY; // Align with current view
      
      // Draw background image to background canvas
      this.bgCtx.clearRect(0, 0, 240, 282);
      this.bgCtx.drawImage(img, 0, -this.backgroundOffsetY);
      
      this.redrawCanvas();
      console.log('Photo captured and set as background');
    };
    
    img.src = imageData;
    this.closeCameraInterface();
  }
  
  closeCameraInterface() {
    // Stop camera stream
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach(track => track.stop());
      this.cameraStream = null;
    }
    
    // Remove camera overlay
    const overlay = document.getElementById('camera-overlay');
    if (overlay) {
      overlay.remove();
    }
  }
  
  playColorSound() {
    if (this.isMuted) {
      console.log('Sound is muted, skipping color sound');
      return;
    }
    
    if (!this.audioContext) {
      console.log('Audio context not available, skipping color sound');
      return;
    }
    
    // Resume audio context if needed (for user interaction requirement)
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume().then(() => {
        this.playColorTone();
      }).catch(e => {
        console.log('Failed to resume audio context:', e);
      });
    } else {
      this.playColorTone();
    }
  }
  
  playColorTone() {
    // Play a pleasant chime sound - different frequencies for different colors
    const colorFrequencies = {
      '#FF0000': 523.25, // C5 - Red
      '#00FF00': 587.33, // D5 - Green
      '#0000FF': 659.25, // E5 - Blue
      '#FFFF00': 698.46, // F5 - Yellow
      '#FF00FF': 783.99, // G5 - Magenta
      '#00FFFF': 880.00, // A5 - Cyan
      '#FFA500': 987.77, // B5 - Orange
      '#800080': 1046.50, // C6 - Purple
      '#FFC0CB': 1174.66, // D6 - Pink
      '#000000': 1318.51  // E6 - Black
    };
    
    const frequency = colorFrequencies[this.currentColor] || 440;
    
    try {
      this.createTone(frequency, 0.2, 'sine');
      console.log('Playing color sound for', this.currentColor, 'at frequency', frequency);
    } catch (error) {
      console.log('Error playing color sound:', error);
    }
  }
  
  playEraserSound() {
    if (this.isMuted) return;
    
    // Resume audio context if needed
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
    
    // Play squeaky eraser sound - high frequency filtered noise with pitch variation
    this.createSquealyEraserSound();
    
    console.log('Playing eraser sound');
  }
  
  createSquealyEraserSound() {
    if (!this.audioContext || this.isMuted) return;
    
    try {
      // Create a squeaky sound with frequency modulation
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      const filterNode = this.audioContext.createBiquadFilter();
      
      // High-pitched squeaky frequency with vibrato
      oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(1200, this.audioContext.currentTime + 0.1);
      oscillator.frequency.exponentialRampToValueAtTime(600, this.audioContext.currentTime + 0.2);
      
      oscillator.type = 'sawtooth';
      
      // High-pass filter for squeaky effect
      filterNode.type = 'highpass';
      filterNode.frequency.setValueAtTime(400, this.audioContext.currentTime);
      
      // Quick fade in/out
      gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.15, this.audioContext.currentTime + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.25);
      
      oscillator.connect(filterNode);
      filterNode.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.25);
    } catch (error) {
      console.log('Error playing squeaky eraser sound:', error);
    }
  }
  
  // Animal Sound Generation Functions
  playCatSound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Meow sound - frequency sweep with harmonics
      const oscillator1 = this.audioContext.createOscillator();
      const oscillator2 = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      
      oscillator1.frequency.setValueAtTime(400, this.audioContext.currentTime);
      oscillator1.frequency.exponentialRampToValueAtTime(800, this.audioContext.currentTime + 0.1);
      oscillator1.frequency.exponentialRampToValueAtTime(300, this.audioContext.currentTime + 0.3);
      oscillator1.type = 'triangle';
      
      oscillator2.frequency.setValueAtTime(800, this.audioContext.currentTime);
      oscillator2.frequency.exponentialRampToValueAtTime(1600, this.audioContext.currentTime + 0.1);
      oscillator2.frequency.exponentialRampToValueAtTime(600, this.audioContext.currentTime + 0.3);
      oscillator2.type = 'sine';
      
      gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.4);
      
      oscillator1.connect(gainNode);
      oscillator2.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator1.start(this.audioContext.currentTime);
      oscillator2.start(this.audioContext.currentTime);
      oscillator1.stop(this.audioContext.currentTime + 0.4);
      oscillator2.stop(this.audioContext.currentTime + 0.4);
    } catch (error) {
      console.log('Error playing cat sound:', error);
    }
  }
  
  playDogSound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Woof sound - short bursts with noise
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      const filterNode = this.audioContext.createBiquadFilter();
      
      oscillator.frequency.setValueAtTime(200, this.audioContext.currentTime);
      oscillator.frequency.setValueAtTime(150, this.audioContext.currentTime + 0.05);
      oscillator.type = 'sawtooth';
      
      filterNode.type = 'lowpass';
      filterNode.frequency.setValueAtTime(800, this.audioContext.currentTime);
      
      gainNode.gain.setValueAtTime(0.15, this.audioContext.currentTime);
      gainNode.gain.setValueAtTime(0, this.audioContext.currentTime + 0.08);
      gainNode.gain.setValueAtTime(0.15, this.audioContext.currentTime + 0.12);
      gainNode.gain.setValueAtTime(0, this.audioContext.currentTime + 0.2);
      
      oscillator.connect(filterNode);
      filterNode.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.25);
    } catch (error) {
      console.log('Error playing dog sound:', error);
    }
  }
  
  playCowSound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Moo sound - low frequency with vibrato
      const oscillator = this.audioContext.createOscillator();
      const lfoOscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      const lfoGain = this.audioContext.createGain();
      
      oscillator.frequency.setValueAtTime(120, this.audioContext.currentTime);
      oscillator.type = 'sawtooth';
      
      // LFO for vibrato
      lfoOscillator.frequency.setValueAtTime(6, this.audioContext.currentTime);
      lfoGain.gain.setValueAtTime(10, this.audioContext.currentTime);
      
      gainNode.gain.setValueAtTime(0.12, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.8);
      
      lfoOscillator.connect(lfoGain);
      lfoGain.connect(oscillator.frequency);
      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator.start(this.audioContext.currentTime);
      lfoOscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.8);
      lfoOscillator.stop(this.audioContext.currentTime + 0.8);
    } catch (error) {
      console.log('Error playing cow sound:', error);
    }
  }
  
  playChickenSound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Cluck sound - rapid frequency changes
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      
      oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
      oscillator.frequency.setValueAtTime(400, this.audioContext.currentTime + 0.05);
      oscillator.frequency.setValueAtTime(600, this.audioContext.currentTime + 0.1);
      oscillator.frequency.setValueAtTime(300, this.audioContext.currentTime + 0.15);
      oscillator.type = 'square';
      
      gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
      gainNode.gain.setValueAtTime(0, this.audioContext.currentTime + 0.05);
      gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime + 0.1);
      gainNode.gain.setValueAtTime(0, this.audioContext.currentTime + 0.15);
      gainNode.gain.setValueAtTime(0.08, this.audioContext.currentTime + 0.2);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.4);
      
      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.4);
    } catch (error) {
      console.log('Error playing chicken sound:', error);
    }
  }
  
  playPigSound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Oink sound - nasal quality with harmonics
      const oscillator1 = this.audioContext.createOscillator();
      const oscillator2 = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      const filterNode = this.audioContext.createBiquadFilter();
      
      oscillator1.frequency.setValueAtTime(300, this.audioContext.currentTime);
      oscillator1.frequency.exponentialRampToValueAtTime(180, this.audioContext.currentTime + 0.2);
      oscillator1.type = 'sawtooth';
      
      oscillator2.frequency.setValueAtTime(900, this.audioContext.currentTime);
      oscillator2.frequency.exponentialRampToValueAtTime(540, this.audioContext.currentTime + 0.2);
      oscillator2.type = 'triangle';
      
      filterNode.type = 'bandpass';
      filterNode.frequency.setValueAtTime(600, this.audioContext.currentTime);
      filterNode.Q.setValueAtTime(5, this.audioContext.currentTime);
      
      gainNode.gain.setValueAtTime(0.12, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
      
      oscillator1.connect(filterNode);
      oscillator2.connect(filterNode);
      filterNode.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator1.start(this.audioContext.currentTime);
      oscillator2.start(this.audioContext.currentTime);
      oscillator1.stop(this.audioContext.currentTime + 0.3);
      oscillator2.stop(this.audioContext.currentTime + 0.3);
    } catch (error) {
      console.log('Error playing pig sound:', error);
    }
  }
  
  playDonkeySound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Hee-haw sound - alternating high and low frequencies
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      
      oscillator.frequency.setValueAtTime(600, this.audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(400, this.audioContext.currentTime + 0.2);
      oscillator.frequency.exponentialRampToValueAtTime(200, this.audioContext.currentTime + 0.4);
      oscillator.frequency.exponentialRampToValueAtTime(150, this.audioContext.currentTime + 0.6);
      oscillator.type = 'sawtooth';
      
      gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.7);
      
      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.7);
    } catch (error) {
      console.log('Error playing donkey sound:', error);
    }
  }
  
  playHorseSound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Neigh sound - complex frequency sweep
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      const filterNode = this.audioContext.createBiquadFilter();
      
      oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(400, this.audioContext.currentTime + 0.3);
      oscillator.frequency.exponentialRampToValueAtTime(600, this.audioContext.currentTime + 0.5);
      oscillator.frequency.exponentialRampToValueAtTime(200, this.audioContext.currentTime + 0.8);
      oscillator.type = 'sawtooth';
      
      filterNode.type = 'lowpass';
      filterNode.frequency.setValueAtTime(1200, this.audioContext.currentTime);
      filterNode.frequency.exponentialRampToValueAtTime(400, this.audioContext.currentTime + 0.8);
      
      gainNode.gain.setValueAtTime(0.12, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.8);
      
      oscillator.connect(filterNode);
      filterNode.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.8);
    } catch (error) {
      console.log('Error playing horse sound:', error);
    }
  }
  
  playMonkeySound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Monkey chatter - rapid frequency changes
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      
      oscillator.frequency.setValueAtTime(1000, this.audioContext.currentTime);
      oscillator.frequency.setValueAtTime(1500, this.audioContext.currentTime + 0.05);
      oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime + 0.1);
      oscillator.frequency.setValueAtTime(1200, this.audioContext.currentTime + 0.15);
      oscillator.frequency.setValueAtTime(600, this.audioContext.currentTime + 0.2);
      oscillator.frequency.setValueAtTime(900, this.audioContext.currentTime + 0.25);
      oscillator.type = 'triangle';
      
      gainNode.gain.setValueAtTime(0.08, this.audioContext.currentTime);
      gainNode.gain.setValueAtTime(0, this.audioContext.currentTime + 0.03);
      gainNode.gain.setValueAtTime(0.08, this.audioContext.currentTime + 0.05);
      gainNode.gain.setValueAtTime(0, this.audioContext.currentTime + 0.08);
      gainNode.gain.setValueAtTime(0.08, this.audioContext.currentTime + 0.1);
      gainNode.gain.setValueAtTime(0, this.audioContext.currentTime + 0.13);
      gainNode.gain.setValueAtTime(0.08, this.audioContext.currentTime + 0.15);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
      
      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.3);
    } catch (error) {
      console.log('Error playing monkey sound:', error);
    }
  }
  
  playPencilSound() {
    if (!this.audioContext || this.isMuted) return;
    try {
      // Pencil drawing sound - soft scratching noise
      const bufferSize = this.audioContext.sampleRate * 0.15;
      const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
      const output = buffer.getChannelData(0);
      
      // Generate soft scratching noise
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * 0.3;
      }
      
      const whiteNoise = this.audioContext.createBufferSource();
      whiteNoise.buffer = buffer;
      
      const filter = this.audioContext.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2000, this.audioContext.currentTime);
      
      const gainNode = this.audioContext.createGain();
      gainNode.gain.setValueAtTime(0.05, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.15);
      
      whiteNoise.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      whiteNoise.start(this.audioContext.currentTime);
    } catch (error) {
      console.log('Error playing pencil sound:', error);
    }
  }
  
  handleColorPickerClick(e) {
    // Only handle click if no touch events are active
    if (!this.touchEventActive) {
      e.preventDefault();
      this.toggleColorPicker();
    }
  }

  handleColorPickerTouchStart(e) {
    e.preventDefault();
    this.touchEventActive = true;
    this.isHoldingColorPicker = true;
    this.colorPickerHoldStart = Date.now();
    this.colorPickerHoldTimer = setTimeout(() => {
      // Show brush size indicator after holding for 500ms
      this.showBrushSizeIndicator();
    }, 500);
  }
  
  handleColorPickerTouchEnd(e) {
    e.preventDefault();
    if (this.colorPickerHoldTimer) {
      clearTimeout(this.colorPickerHoldTimer);
      const holdDuration = Date.now() - this.colorPickerHoldStart;
      if (holdDuration < 500) {
        // Quick tap - toggle color picker
        this.toggleColorPicker();
      }
    }
    this.isHoldingColorPicker = false;
    this.hideBrushSizeIndicator();
    
    // Reset touch event flag after a brief delay
    setTimeout(() => {
      this.touchEventActive = false;
    }, 100);
  }
  
  handleColorPickerMouseDown(e) {
    this.isHoldingColorPicker = true;
    this.colorPickerHoldStart = Date.now();
    this.colorPickerHoldTimer = setTimeout(() => {
      this.showBrushSizeIndicator();
    }, 500);
  }
  
  handleColorPickerMouseUp(e) {
    if (this.colorPickerHoldTimer) {
      clearTimeout(this.colorPickerHoldTimer);
      const holdDuration = Date.now() - this.colorPickerHoldStart;
      // if (holdDuration < 500) {
      //   this.toggleColorPicker();   <--- Delete or comment out this line!
      // }
    }
    this.isHoldingColorPicker = false;
    this.hideBrushSizeIndicator();
  }
  
  increaseBrushSize() {
    this.brushSize = Math.min(50, this.brushSize + 2);
    this.updateBrushSizeIndicator();
    console.log('Brush size increased to:', this.brushSize);
  }
  
  decreaseBrushSize() {
    this.brushSize = Math.max(2, this.brushSize - 2);
    this.updateBrushSizeIndicator();
    console.log('Brush size decreased to:', this.brushSize);
  }
  
  showBrushSizeIndicator() {
    let indicator = document.getElementById('brush-size-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.id = 'brush-size-indicator';
      indicator.className = 'brush-size-indicator';
      document.getElementById('app').appendChild(indicator);
    }
    indicator.style.display = 'block';
    this.updateBrushSizeIndicator();
  }
  
  hideBrushSizeIndicator() {
    const indicator = document.getElementById('brush-size-indicator');
    if (indicator) {
      indicator.style.display = 'none';
    }
  }
  
  updateBrushSizeIndicator() {
    const indicator = document.getElementById('brush-size-indicator');
    if (indicator) {
      indicator.textContent = `Brush Size: ${this.brushSize}px`;
      indicator.innerHTML = `
        <div>Brush Size: ${this.brushSize}px</div>
        <div class="brush-preview" style="width: ${this.brushSize}px; height: ${this.brushSize}px; background-color: ${this.currentColor};"></div>
      `;
    }
  }
  
  scrollCanvas(deltaY) {
    // Update canvas offset for infinite scrolling
    const oldOffset = this.canvasOffsetY;
    this.canvasOffsetY = Math.max(0, Math.min(this.virtualCanvasHeight - 282, this.canvasOffsetY + deltaY));
    
    // Also scroll background image if present
    if (this.backgroundImage) {
      this.backgroundOffsetY = Math.max(0, Math.min(this.backgroundImage.height - 282, this.backgroundOffsetY + deltaY));
    }
    
    // Only redraw if offset actually changed
    if (oldOffset !== this.canvasOffsetY) {
      this.redrawCanvas();
      console.log('Canvas scrolled to offset:', this.canvasOffsetY);
    }
  }
  
  checkAchievement() {
    // Check if the visible canvas area is filled with one color
    const imageData = this.ctx.getImageData(0, 0, 240, 282);
    const pixels = imageData.data;
    
    // Sample pixels to check for uniform color
    const samplePoints = [];
    for (let y = 20; y < 262; y += 20) {
      for (let x = 20; x < 220; x += 20) {
        const index = (y * 240 + x) * 4;
        samplePoints.push({
          r: pixels[index],
          g: pixels[index + 1],
          b: pixels[index + 2],
          a: pixels[index + 3]
        });
      }
    }
    
    // Check if all sample points have similar color (not white background)
    if (samplePoints.length > 0) {
      const firstPixel = samplePoints[0];
      const isUniform = samplePoints.every(pixel => {
        const rDiff = Math.abs(pixel.r - firstPixel.r);
        const gDiff = Math.abs(pixel.g - firstPixel.g);
        const bDiff = Math.abs(pixel.b - firstPixel.b);
        return rDiff < 30 && gDiff < 30 && bDiff < 30 && pixel.a > 200;
      });
      
      // Check if it's not just white background
      const isNotWhite = firstPixel.r < 240 || firstPixel.g < 240 || firstPixel.b < 240;
      
      if (isUniform && isNotWhite && samplePoints.length > 10) {
        this.triggerAchievement();
      }
    }
  }
  
  triggerAchievement() {
    const achievement = document.getElementById('achievement');
    achievement.classList.remove('hidden');
    
    // Play achievement melody if not muted
    this.playAchievementMelody();
    
    // Hide achievement after animation
    setTimeout(() => {
      achievement.classList.add('hidden');
    }, 3000);
    
    console.log('Achievement unlocked!');
  }
  
  playAchievementMelody() {
    if (this.isMuted) return;
    
    // Resume audio context if needed
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
    
    // Play a cheerful melody - "Twinkle Twinkle Little Star" beginning
    const melody = [
      { freq: 523.25, duration: 0.4 }, // C
      { freq: 523.25, duration: 0.4 }, // C
      { freq: 783.99, duration: 0.4 }, // G
      { freq: 783.99, duration: 0.4 }, // G
      { freq: 880.00, duration: 0.4 }, // A
      { freq: 880.00, duration: 0.4 }, // A
      { freq: 783.99, duration: 0.8 }  // G
    ];
    
    let currentTime = 0;
    melody.forEach((note, index) => {
      setTimeout(() => {
        this.createTone(note.freq, note.duration, 'triangle');
      }, currentTime * 1000);
      currentTime += note.duration;
    });
    
    console.log('Playing achievement melody');
  }
}

// ===========================================
// Initialize App
// ===========================================
let drawingApp;

document.addEventListener('DOMContentLoaded', () => {
  drawingApp = new DrawingApp();
});

// ===========================================
// R1 Physical Input Handling
// ===========================================

// Handle R1 scroll wheel events
window.addEventListener('scrollUp', () => {
  console.log('Scroll up detected');
  if (drawingApp) {
    if (drawingApp.isHoldingColorPicker) {
      // Increase brush size when holding color picker
      drawingApp.increaseBrushSize();
    } else {
      // Scroll canvas up (show content below)
      drawingApp.scrollCanvas(-80);
    }
  }
});

window.addEventListener('scrollDown', () => {
  console.log('Scroll down detected');
  if (drawingApp) {
    if (drawingApp.isHoldingColorPicker) {
      // Decrease brush size when holding color picker
      drawingApp.decreaseBrushSize();
    } else {
      // Scroll canvas down (show content above)
      drawingApp.scrollCanvas(80);
    }
  }
});

// Handle R1 side button (PTT) events
window.addEventListener('sideClick', () => {
  console.log('Side button clicked');
  if (drawingApp) {
    // Toggle eraser with side button
    drawingApp.toggleEraser();
  }
});

window.addEventListener('longPressStart', () => {
  console.log('Long press started');
});

window.addEventListener('longPressEnd', () => {
  console.log('Long press ended');
});

// Handle incoming messages from Flutter/WebSocket
window.onPluginMessage = function(data) {
  console.log('Received plugin message:', data);
  
  // Messages can have data in different fields
  if (data.data) {
    try {
      const parsed = typeof data.data === 'string' ? JSON.parse(data.data) : data.data;
      console.log('Parsed data:', parsed);
      // Handle structured data here
    } catch (e) {
      console.log('Data as text:', data.data);
    }
  }
  
  if (data.message) {
    console.log('Message text:', data.message);
    // Handle text messages here
  }
};

// ===========================================
// Sending Messages to Flutter
// ===========================================

// Example: Send message with LLM processing
function sendLLMMessage(message) {
  if (typeof PluginMessageHandler !== 'undefined') {
    const payload = {
      message: message,
      useLLM: true,
      wantsR1Response: false,  // Set to true for R1 voice output
      wantsJournalEntry: false  // Set to true to save to journal
    };
    PluginMessageHandler.postMessage(JSON.stringify(payload));
  } else {
    console.log('PluginMessageHandler not available');
  }
}

// Example: Send SERP API request
function sendSerpRequest(query, searchType = 'search') {
  if (typeof PluginMessageHandler !== 'undefined') {
    const payload = {
      message: JSON.stringify({
        query: query,
        useLocation: false,
        tag: searchType  // 'search', 'image', 'weather', 'finance', etc.
      }),
      useSerpAPI: true
    };
    PluginMessageHandler.postMessage(JSON.stringify(payload));
  }
}

// ===========================================
// Accelerometer Access
// ===========================================

let accelerometerRunning = false;

function startAccelerometer() {
  if (typeof window.creationSensors === 'undefined' || !window.creationSensors.accelerometer) {
    console.log('Accelerometer API not available');
    return;
  }
  
  try {
    window.creationSensors.accelerometer.start((data) => {
      console.log('Accelerometer data:', data);
      // data = { x: 0.1, y: -0.2, z: 0.98 }
      // Update your UI with accelerometer values
    }, { frequency: 60 });
    
    accelerometerRunning = true;
    console.log('Accelerometer started');
  } catch (e) {
    console.error('Error starting accelerometer:', e);
  }
}

function stopAccelerometer() {
  if (window.creationSensors && window.creationSensors.accelerometer && accelerometerRunning) {
    try {
      window.creationSensors.accelerometer.stop();
      accelerometerRunning = false;
      console.log('Accelerometer stopped');
    } catch (e) {
      console.error('Error stopping accelerometer:', e);
    }
  }
}

// ===========================================
// Persistent Storage
// ===========================================

// Save data to persistent storage
async function saveToStorage(key, value) {
  if (window.creationStorage) {
    try {
      // CreationStorage expects base64 encoded strings
      const encoded = btoa(JSON.stringify(value));
      await window.creationStorage.plain.setItem(key, encoded);
      console.log('Data saved to storage');
    } catch (e) {
      console.error('Error saving to storage:', e);
    }
  } else {
    // Fallback to localStorage for browser testing
    localStorage.setItem(key, JSON.stringify(value));
  }
}

// Load data from persistent storage
async function loadFromStorage(key) {
  if (window.creationStorage) {
    try {
      const stored = await window.creationStorage.plain.getItem(key);
      if (stored) {
        // Decode from base64
        return JSON.parse(atob(stored));
      }
    } catch (e) {
      console.error('Error loading from storage:', e);
    }
  } else {
    // Fallback to localStorage
    const stored = localStorage.getItem(key);
    if (stored) {
      return JSON.parse(stored);
    }
  }
  return null;
}

// ===========================================
// Example Usage
// ===========================================

// Example: Request cat facts from LLM
function requestCatFacts() {
  const message = 'Tell me 5 facts about cats. Respond ONLY with valid JSON in this exact format: {"facts":["fact1","fact2","fact3","fact4","fact5"]}';
  sendLLMMessage(message);
}

// Example: Search the web
function searchWeb(query) {
  sendSerpRequest(query, 'search');
}

// Example: Get weather
function getWeather(location) {
  sendSerpRequest(`weather ${location}`, 'weather');
}

// ===========================================
// Initialization
// ===========================================

document.addEventListener('DOMContentLoaded', () => {
  console.log('R1 Plugin initialized!');
  
  // Add keyboard fallback for development (Space = side button)
  if (typeof PluginMessageHandler === 'undefined') {
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space') {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('sideClick'));
      }
    });
  }
  
  // Example: Set up button handlers
  const testButton = document.getElementById('testButton');
  if (testButton) {
    testButton.addEventListener('click', () => {
      requestCatFacts();
    });
  }
  
  const searchButton = document.getElementById('searchButton');
  if (searchButton) {
    searchButton.addEventListener('click', () => {
      const query = document.getElementById('searchInput')?.value || 'R1 device';
      searchWeb(query);
    });
  }
  
  const accelButton = document.getElementById('accelButton');
  if (accelButton) {
    accelButton.addEventListener('click', () => {
      if (accelerometerRunning) {
        stopAccelerometer();
        accelButton.textContent = 'Start Accelerometer';
      } else {
        startAccelerometer();
        accelButton.textContent = 'Stop Accelerometer';
      }
    });
  }
});

// Your app code starts here
console.log('R1 Plugin Template Ready!');
console.log('Available APIs:');
console.log('- PluginMessageHandler: Send messages with LLM/SERP');
console.log('- window.onPluginMessage: Receive messages');
console.log('- window.creationStorage: Persistent storage');
console.log('- window.creationSensors: Accelerometer access');
console.log('- Hardware events: scrollUp, scrollDown, sideClick');