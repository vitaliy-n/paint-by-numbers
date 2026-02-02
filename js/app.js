/**
 * Main Application - Paint by Numbers Generator
 * Handles UI interactions and coordinates all modules
 */

class PaintByNumbersApp {
    constructor() {
        // Initialize modules
        this.imageProcessor = new ImageProcessor();
        this.colorQuantizer = new ColorQuantizer();
        this.regionDetector = new RegionDetector();
        this.numberPlacer = new NumberPlacer();
        this.exporter = new Exporter();

        // State
        this.currentImage = null;
        this.processedData = null;
        this.settings = {
            colorCount: 20,
            resolution: 1000,
            detailLevel: 'high',
            edgeSensitivity: 70,
            contourThickness: 0.5,
            fontSize: 'small',
            minRegionSize: 25,
            blurAmount: 0,
            kmeansIterations: 40,
            contrast: 110,
            saturation: 105,
            outputFormat: 'A4',
            showContourOnly: false,
            showColoredPreview: true
        };

        // Zoom state
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.isPanning = false;
        this.lastPanPoint = { x: 0, y: 0 };

        // History
        this.history = this.loadHistory();

        // Initialize UI
        this.initializeUI();
        this.bindEvents();
    }

    /**
     * Initialize UI elements
     */
    initializeUI() {
        // Main sections
        this.uploadSection = document.getElementById('uploadSection');
        this.editorSection = document.getElementById('editorSection');
        this.paletteSection = document.getElementById('paletteSection');

        // Canvases
        this.originalCanvas = document.getElementById('originalCanvas');
        this.resultCanvas = document.getElementById('resultCanvas');
        this.originalCtx = this.originalCanvas.getContext('2d');
        this.resultCtx = this.resultCanvas.getContext('2d');

        // Controls
        this.dropZone = document.getElementById('dropZone');
        this.fileInput = document.getElementById('fileInput');
        this.selectFileBtn = document.getElementById('selectFileBtn');

        // Settings controls
        this.colorCountSlider = document.getElementById('colorCount');
        this.colorCountValue = document.getElementById('colorCountValue');
        this.minRegionSlider = document.getElementById('minRegionSize');
        this.minRegionValue = document.getElementById('minRegionValue');
        this.outputFormatSelect = document.getElementById('outputFormat');
        this.showContourOnlyCheckbox = document.getElementById('showContourOnly');
        this.showColoredPreviewCheckbox = document.getElementById('showColoredPreview');

        // Buttons
        this.generateBtn = document.getElementById('generateBtn');
        this.downloadPdfBtn = document.getElementById('downloadPdfBtn');
        this.downloadPngBtn = document.getElementById('downloadPngBtn');
        this.printBtn = document.getElementById('printBtn');
        this.newImageBtn = document.getElementById('newImageBtn');
        this.historyBtn = document.getElementById('historyBtn');

        // Zoom controls
        this.zoomInBtn = document.getElementById('zoomInBtn');
        this.zoomOutBtn = document.getElementById('zoomOutBtn');
        this.resetZoomBtn = document.getElementById('resetZoomBtn');
        this.zoomLevelSpan = document.getElementById('zoomLevel');

        // Modal
        this.historyModal = document.getElementById('historyModal');
        this.historyList = document.getElementById('historyList');
        this.closeHistoryBtn = document.getElementById('closeHistoryBtn');

        // Other
        this.colorPalette = document.getElementById('colorPalette');
        this.processingSpinner = document.getElementById('processingSpinner');
        this.resultPlaceholder = document.getElementById('resultPlaceholder');
        this.resultContainer = document.getElementById('resultContainer');
        
        // Progress elements
        this.progressBarContainer = document.getElementById('progressBarContainer');
        this.progressBarFill = document.getElementById('progressBarFill');
        this.progressMessage = document.getElementById('progressMessage');
        this.progressText = document.getElementById('progressText');
    }

    /**
     * Bind all event listeners
     */
    bindEvents() {
        // File upload
        this.dropZone.addEventListener('dragover', (e) => this.handleDragOver(e));
        this.dropZone.addEventListener('dragleave', (e) => this.handleDragLeave(e));
        this.dropZone.addEventListener('drop', (e) => this.handleDrop(e));
        this.selectFileBtn.addEventListener('click', () => this.fileInput.click());
        this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));

        // Settings - Sliders
        this.bindSlider('colorCount', 'colorCountValue', 'colorCount');
        this.bindSlider('resolution', 'resolutionValue', 'resolution');
        this.bindSlider('minRegionSize', 'minRegionValue', 'minRegionSize');
        this.bindSlider('edgeSensitivity', 'edgeSensitivityValue', 'edgeSensitivity');
        this.bindSlider('blurAmount', 'blurAmountValue', 'blurAmount');
        this.bindSlider('kmeansIterations', 'kmeansIterValue', 'kmeansIterations');
        this.bindSlider('contrast', 'contrastValue', 'contrast');
        this.bindSlider('saturation', 'saturationValue', 'saturation');

        this.outputFormatSelect.addEventListener('change', (e) => {
            this.settings.outputFormat = e.target.value;
        });

        this.showContourOnlyCheckbox.addEventListener('change', (e) => {
            this.settings.showContourOnly = e.target.checked;
        });

        this.showColoredPreviewCheckbox.addEventListener('change', (e) => {
            this.settings.showColoredPreview = e.target.checked;
        });

        // Detail level buttons
        document.querySelectorAll('.detail-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.detail-btn').forEach(b => {
                    b.classList.remove('border-purple-500', 'bg-purple-50', 'text-purple-600');
                    b.classList.add('border-gray-200', 'text-gray-600');
                });
                e.target.classList.remove('border-gray-200', 'text-gray-600');
                e.target.classList.add('border-purple-500', 'bg-purple-50', 'text-purple-600');
                this.settings.detailLevel = e.target.dataset.detail;
            });
        });

        // Contour thickness buttons
        document.querySelectorAll('.contour-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.contour-btn').forEach(b => {
                    b.classList.remove('border-purple-500', 'bg-purple-50', 'text-purple-600');
                    b.classList.add('border-gray-200', 'text-gray-600');
                });
                e.target.classList.remove('border-gray-200', 'text-gray-600');
                e.target.classList.add('border-purple-500', 'bg-purple-50', 'text-purple-600');
                this.settings.contourThickness = parseFloat(e.target.dataset.contour);
            });
        });

        // Font size buttons
        document.querySelectorAll('.fontsize-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.fontsize-btn').forEach(b => {
                    b.classList.remove('border-purple-500', 'bg-purple-50', 'text-purple-600');
                    b.classList.add('border-gray-200', 'text-gray-600');
                });
                e.target.classList.remove('border-gray-200', 'text-gray-600');
                e.target.classList.add('border-purple-500', 'bg-purple-50', 'text-purple-600');
                this.settings.fontSize = e.target.dataset.fontsize;
            });
        });

        // Action buttons
        this.generateBtn.addEventListener('click', () => this.generate());
        this.downloadPdfBtn.addEventListener('click', () => this.downloadPDF());
        this.downloadPngBtn.addEventListener('click', () => this.downloadPNG());
        this.printBtn.addEventListener('click', () => this.print());
        this.newImageBtn.addEventListener('click', () => this.reset());

        // History
        this.historyBtn.addEventListener('click', () => this.showHistory());
        this.closeHistoryBtn.addEventListener('click', () => this.hideHistory());
        this.historyModal.addEventListener('click', (e) => {
            if (e.target === this.historyModal) this.hideHistory();
        });

        // Zoom controls
        this.zoomInBtn.addEventListener('click', () => this.zoomIn());
        this.zoomOutBtn.addEventListener('click', () => this.zoomOut());
        this.resetZoomBtn.addEventListener('click', () => this.resetZoom());

        // Pan controls
        this.resultContainer.addEventListener('mousedown', (e) => this.startPan(e));
        this.resultContainer.addEventListener('mousemove', (e) => this.doPan(e));
        this.resultContainer.addEventListener('mouseup', () => this.endPan());
        this.resultContainer.addEventListener('mouseleave', () => this.endPan());
        this.resultContainer.addEventListener('wheel', (e) => this.handleWheel(e));

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.hideHistory();
        });
    }

    /**
     * Helper to bind slider controls
     */
    bindSlider(sliderId, valueId, settingKey) {
        const slider = document.getElementById(sliderId);
        const valueSpan = document.getElementById(valueId);
        if (slider && valueSpan) {
            slider.addEventListener('input', (e) => {
                this.settings[settingKey] = parseInt(e.target.value);
                valueSpan.textContent = this.settings[settingKey];
            });
        }
    }

    /**
     * Handle drag over event
     */
    handleDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        this.dropZone.classList.add('drag-over');
    }

    /**
     * Handle drag leave event
     */
    handleDragLeave(e) {
        e.preventDefault();
        e.stopPropagation();
        this.dropZone.classList.remove('drag-over');
    }

    /**
     * Handle file drop
     */
    handleDrop(e) {
        e.preventDefault();
        e.stopPropagation();
        this.dropZone.classList.remove('drag-over');

        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.loadFile(files[0]);
        }
    }

    /**
     * Handle file selection
     */
    handleFileSelect(e) {
        const files = e.target.files;
        if (files.length > 0) {
            this.loadFile(files[0]);
        }
    }

    /**
     * Load and process image file
     */
    async loadFile(file) {
        try {
            this.showToast('Завантаження зображення...', 'info');
            
            const img = await this.imageProcessor.loadImage(file);
            this.currentImage = img;

            // Scale image
            const scaled = this.imageProcessor.scaleImage(img);
            
            // Draw on original canvas
            this.originalCanvas.width = scaled.width;
            this.originalCanvas.height = scaled.height;
            this.originalCtx.drawImage(scaled.canvas, 0, 0);

            // Prepare result canvas
            this.resultCanvas.width = scaled.width;
            this.resultCanvas.height = scaled.height;

            // Show editor section
            this.uploadSection.classList.add('hidden');
            this.editorSection.classList.remove('hidden');

            this.showToast('Зображення завантажено! Налаштуйте параметри та натисніть "Згенерувати"', 'success');
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    }

    /**
     * Generate paint by numbers
     */
    async generate() {
        if (!this.currentImage) {
            this.showToast('Спочатку завантажте зображення', 'error');
            return;
        }

        try {
            this.setProcessing(true);
            this.resultPlaceholder.classList.add('hidden');

            // Get scaled image data with custom resolution
            this.updateProgress(2, 'Масштабування зображення...');
            const scaled = this.imageProcessor.scaleImage(this.currentImage, this.settings.resolution);
            let imageData = this.imageProcessor.getImageData(scaled.canvas);

            // Apply contrast and saturation adjustments
            this.updateProgress(5, 'Корекція кольорів...');
            imageData = this.imageProcessor.adjustContrastSaturation(
                imageData, 
                this.settings.contrast / 100, 
                this.settings.saturation / 100
            );

            // Preprocess based on detail level and blur
            this.updateProgress(8, 'Попередня обробка...');
            imageData = this.imageProcessor.preprocess(
                imageData, 
                this.settings.detailLevel,
                this.settings.blurAmount
            );

            // Quantize colors with custom iterations
            this.colorQuantizer.maxIterations = this.settings.kmeansIterations;
            const { quantizedData, palette } = await this.colorQuantizer.quantize(
                imageData,
                this.settings.colorCount,
                (progress, message) => this.updateProgress(progress, message)
            );

            // Detect regions with edge sensitivity
            const { regions, labelMap, boundaryMap, colorIndexMap } = await this.regionDetector.detectRegions(
                quantizedData,
                palette,
                this.settings.minRegionSize,
                this.settings.edgeSensitivity,
                (progress, message) => this.updateProgress(progress, message)
            );

            this.updateProgress(92, 'Рендеринг результату...');

            // Render result
            const { coloredCanvas, bwCanvas } = this.numberPlacer.render({
                width: scaled.width,
                height: scaled.height,
                regions,
                palette,
                boundaryMap,
                labelMap,
                colorIndexMap,
                contourThickness: this.settings.contourThickness,
                fontSize: this.settings.fontSize,
                showNumbers: !this.settings.showContourOnly,
                showColored: this.settings.showColoredPreview
            });

            // Store processed data
            this.processedData = {
                coloredCanvas,
                bwCanvas,
                palette,
                regions,
                width: scaled.width,
                height: scaled.height
            };

            // Display result
            this.displayResult();

            // Show palette
            this.displayPalette(palette);

            // Enable export buttons
            this.enableExportButtons();

            // Save to history
            this.saveToHistory();

            this.updateProgress(100, 'Готово!');
            this.showToast('Розмальовку згенеровано успішно!', 'success');

        } catch (error) {
            console.error('Generation error:', error);
            this.showToast('Помилка при генерації: ' + error.message, 'error');
        } finally {
            this.setProcessing(false);
        }
    }

    /**
     * Display the result on canvas
     */
    displayResult() {
        if (!this.processedData) return;

        const sourceCanvas = this.settings.showColoredPreview 
            ? this.processedData.coloredCanvas 
            : this.processedData.bwCanvas;

        this.resultCanvas.width = sourceCanvas.width;
        this.resultCanvas.height = sourceCanvas.height;
        this.resultCtx.drawImage(sourceCanvas, 0, 0);

        this.applyZoomTransform();
    }

    /**
     * Display color palette
     */
    displayPalette(palette) {
        this.paletteSection.classList.remove('hidden');
        this.colorPalette.innerHTML = '';

        // Sort palette by number
        const sortedPalette = [...palette].sort((a, b) => a.number - b.number);

        for (const color of sortedPalette) {
            const item = document.createElement('div');
            item.className = 'color-item';
            item.innerHTML = `
                <div class="color-swatch" style="background-color: ${color.hex}"></div>
                <span class="color-number">${color.number}</span>
                <span class="color-hex">${color.hex}</span>
            `;
            item.title = `Колір ${color.number}: ${color.hex} (${color.percentage}%)`;
            this.colorPalette.appendChild(item);
        }
    }

    /**
     * Update progress indicator
     */
    updateProgress(progress, message) {
        console.log(`[${progress}%] ${message}`);
        
        // Update progress bar
        if (this.progressBarFill) {
            this.progressBarFill.style.width = `${progress}%`;
        }
        if (this.progressMessage) {
            this.progressMessage.textContent = message;
        }
        if (this.progressText) {
            this.progressText.textContent = `${progress}%`;
        }
    }

    /**
     * Set processing state
     */
    setProcessing(isProcessing) {
        if (isProcessing) {
            this.processingSpinner.classList.remove('hidden');
            this.progressBarContainer.classList.remove('hidden');
            this.generateBtn.disabled = true;
            this.generateBtn.classList.add('opacity-50', 'cursor-not-allowed');
            this.updateProgress(0, 'Початок обробки...');
        } else {
            this.processingSpinner.classList.add('hidden');
            this.progressBarContainer.classList.add('hidden');
            this.generateBtn.disabled = false;
            this.generateBtn.classList.remove('opacity-50', 'cursor-not-allowed');
        }
    }

    /**
     * Enable export buttons
     */
    enableExportButtons() {
        this.downloadPdfBtn.disabled = false;
        this.downloadPngBtn.disabled = false;
        this.printBtn.disabled = false;
    }

    /**
     * Download as PDF
     */
    async downloadPDF() {
        if (!this.processedData) {
            this.showToast('Спочатку згенеруйте розмальовку', 'error');
            return;
        }

        try {
            this.showToast('Генерація PDF...', 'info');

            const paletteCanvas = this.numberPlacer.createPaletteImage(this.processedData.palette);

            const blob = await this.exporter.exportToPDF({
                bwCanvas: this.processedData.bwCanvas,
                coloredCanvas: this.processedData.coloredCanvas,
                paletteCanvas,
                format: this.settings.outputFormat
            });

            this.exporter.downloadBlob(blob, 'paint-by-numbers.pdf');
            this.showToast('PDF завантажено!', 'success');
        } catch (error) {
            this.showToast('Помилка при створенні PDF: ' + error.message, 'error');
        }
    }

    /**
     * Download as PNG
     */
    async downloadPNG() {
        if (!this.processedData) {
            this.showToast('Спочатку згенеруйте розмальовку', 'error');
            return;
        }

        try {
            const blob = await this.exporter.exportToPNG(this.processedData.bwCanvas);
            this.exporter.downloadBlob(blob, 'paint-by-numbers.png');
            this.showToast('PNG завантажено!', 'success');
        } catch (error) {
            this.showToast('Помилка при створенні PNG: ' + error.message, 'error');
        }
    }

    /**
     * Print result
     */
    print() {
        if (!this.processedData) {
            this.showToast('Спочатку згенеруйте розмальовку', 'error');
            return;
        }

        try {
            this.exporter.print(this.processedData.bwCanvas);
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    }

    /**
     * Reset to initial state
     */
    reset() {
        this.currentImage = null;
        this.processedData = null;
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;

        // Reset canvases
        this.originalCtx.clearRect(0, 0, this.originalCanvas.width, this.originalCanvas.height);
        this.resultCtx.clearRect(0, 0, this.resultCanvas.width, this.resultCanvas.height);

        // Hide editor, show upload
        this.editorSection.classList.add('hidden');
        this.uploadSection.classList.remove('hidden');
        this.paletteSection.classList.add('hidden');
        this.resultPlaceholder.classList.remove('hidden');

        // Disable export buttons
        this.downloadPdfBtn.disabled = true;
        this.downloadPngBtn.disabled = true;
        this.printBtn.disabled = true;

        // Reset file input
        this.fileInput.value = '';

        // Reset zoom display
        this.updateZoomDisplay();
    }

    /**
     * Zoom controls
     */
    zoomIn() {
        this.zoom = Math.min(this.zoom * 1.25, 5);
        this.applyZoomTransform();
    }

    zoomOut() {
        this.zoom = Math.max(this.zoom / 1.25, 0.25);
        this.applyZoomTransform();
    }

    resetZoom() {
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.applyZoomTransform();
    }

    applyZoomTransform() {
        this.resultCanvas.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
        this.updateZoomDisplay();
    }

    updateZoomDisplay() {
        this.zoomLevelSpan.textContent = Math.round(this.zoom * 100) + '%';
    }

    handleWheel(e) {
        e.preventDefault();
        if (e.deltaY < 0) {
            this.zoomIn();
        } else {
            this.zoomOut();
        }
    }

    startPan(e) {
        this.isPanning = true;
        this.lastPanPoint = { x: e.clientX, y: e.clientY };
        this.resultContainer.style.cursor = 'grabbing';
    }

    doPan(e) {
        if (!this.isPanning) return;
        
        const dx = e.clientX - this.lastPanPoint.x;
        const dy = e.clientY - this.lastPanPoint.y;
        
        this.panX += dx;
        this.panY += dy;
        
        this.lastPanPoint = { x: e.clientX, y: e.clientY };
        this.applyZoomTransform();
    }

    endPan() {
        this.isPanning = false;
        this.resultContainer.style.cursor = 'grab';
    }

    /**
     * History management
     */
    loadHistory() {
        try {
            const saved = localStorage.getItem('paintByNumbersHistory');
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    }

    saveHistory() {
        try {
            // Keep only last 5 items
            const toSave = this.history.slice(0, 5);
            localStorage.setItem('paintByNumbersHistory', JSON.stringify(toSave));
        } catch (e) {
            console.warn('Could not save history:', e);
        }
    }

    saveToHistory() {
        if (!this.currentImage || !this.processedData) return;

        const thumbnail = this.imageProcessor.createThumbnail(this.currentImage);
        
        const entry = {
            id: Date.now(),
            date: new Date().toLocaleString('uk-UA'),
            thumbnail,
            settings: { ...this.settings },
            colorCount: this.processedData.palette.length,
            regionCount: this.processedData.regions.length
        };

        this.history.unshift(entry);
        this.history = this.history.slice(0, 5);
        this.saveHistory();
    }

    showHistory() {
        this.historyModal.classList.remove('hidden');
        this.renderHistoryList();
    }

    hideHistory() {
        this.historyModal.classList.add('hidden');
    }

    renderHistoryList() {
        if (this.history.length === 0) {
            this.historyList.innerHTML = '<p class="text-gray-500 text-center py-8">Історія порожня</p>';
            return;
        }

        this.historyList.innerHTML = this.history.map(entry => `
            <div class="history-item" data-id="${entry.id}">
                <img src="${entry.thumbnail}" alt="Thumbnail">
                <div class="history-item-info">
                    <div class="history-item-date">${entry.date}</div>
                    <div class="history-item-settings">
                        Кольорів: ${entry.colorCount} | 
                        Областей: ${entry.regionCount} |
                        Деталізація: ${entry.settings.detailLevel}
                    </div>
                </div>
            </div>
        `).join('');
    }

    /**
     * Show toast notification
     */
    showToast(message, type = 'info') {
        // Remove existing toasts
        document.querySelectorAll('.toast').forEach(t => t.remove());

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('hiding');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new PaintByNumbersApp();
});
