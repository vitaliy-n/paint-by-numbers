/**
 * Image Processor - Handles image loading, scaling, and preprocessing
 */

class ImageProcessor {
    constructor() {
        this.maxSize = 800;
        this.workingCanvas = document.createElement('canvas');
        this.workingCtx = this.workingCanvas.getContext('2d', { willReadFrequently: true });
    }

    /**
     * Load image from file
     * @param {File} file - The image file to load
     * @returns {Promise<HTMLImageElement>}
     */
    loadImage(file) {
        return new Promise((resolve, reject) => {
            if (!file.type.match(/image\/(jpeg|png|webp)/)) {
                reject(new Error('Непідтримуваний формат. Використовуйте JPG, PNG або WEBP.'));
                return;
            }

            if (file.size > 10 * 1024 * 1024) {
                reject(new Error('Файл занадто великий. Максимальний розмір: 10MB.'));
                return;
            }

            const reader = new FileReader();
            const img = new Image();

            reader.onload = (e) => {
                img.onload = () => resolve(img);
                img.onerror = () => reject(new Error('Не вдалося завантажити зображення.'));
                img.src = e.target.result;
            };

            reader.onerror = () => reject(new Error('Помилка читання файлу.'));
            reader.readAsDataURL(file);
        });
    }

    /**
     * Scale image to working size while maintaining aspect ratio
     * @param {HTMLImageElement} img - The image to scale
     * @param {number} maxSize - Maximum dimension
     * @returns {Object} - {canvas, width, height, scale}
     */
    scaleImage(img, maxSize = this.maxSize) {
        let width = img.width;
        let height = img.height;
        let scale = 1;

        if (width > maxSize || height > maxSize) {
            if (width > height) {
                scale = maxSize / width;
                height = Math.round(height * scale);
                width = maxSize;
            } else {
                scale = maxSize / height;
                width = Math.round(width * scale);
                height = maxSize;
            }
        }

        this.workingCanvas.width = width;
        this.workingCanvas.height = height;
        this.workingCtx.drawImage(img, 0, 0, width, height);

        return {
            canvas: this.workingCanvas,
            ctx: this.workingCtx,
            width,
            height,
            scale,
            originalWidth: img.width,
            originalHeight: img.height
        };
    }

    /**
     * Get image data from canvas
     */
    getImageData(canvas = this.workingCanvas) {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        return ctx.getImageData(0, 0, canvas.width, canvas.height);
    }

    /**
     * Apply Gaussian blur for noise reduction
     * @param {ImageData} imageData - The image data to blur
     * @param {number} radius - Blur radius
     * @returns {ImageData}
     */
    applyGaussianBlur(imageData, radius = 1) {
        const { width, height, data } = imageData;
        const output = new Uint8ClampedArray(data);
        
        // Create Gaussian kernel
        const kernel = this.createGaussianKernel(radius);
        const kernelSize = kernel.length;
        const halfKernel = Math.floor(kernelSize / 2);

        // Apply horizontal pass
        const temp = new Uint8ClampedArray(data.length);
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let r = 0, g = 0, b = 0, weightSum = 0;
                
                for (let k = 0; k < kernelSize; k++) {
                    const px = Math.min(Math.max(x + k - halfKernel, 0), width - 1);
                    const idx = (y * width + px) * 4;
                    const weight = kernel[k];
                    
                    r += data[idx] * weight;
                    g += data[idx + 1] * weight;
                    b += data[idx + 2] * weight;
                    weightSum += weight;
                }
                
                const outIdx = (y * width + x) * 4;
                temp[outIdx] = r / weightSum;
                temp[outIdx + 1] = g / weightSum;
                temp[outIdx + 2] = b / weightSum;
                temp[outIdx + 3] = data[outIdx + 3];
            }
        }

        // Apply vertical pass
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let r = 0, g = 0, b = 0, weightSum = 0;
                
                for (let k = 0; k < kernelSize; k++) {
                    const py = Math.min(Math.max(y + k - halfKernel, 0), height - 1);
                    const idx = (py * width + x) * 4;
                    const weight = kernel[k];
                    
                    r += temp[idx] * weight;
                    g += temp[idx + 1] * weight;
                    b += temp[idx + 2] * weight;
                    weightSum += weight;
                }
                
                const outIdx = (y * width + x) * 4;
                output[outIdx] = r / weightSum;
                output[outIdx + 1] = g / weightSum;
                output[outIdx + 2] = b / weightSum;
                output[outIdx + 3] = temp[outIdx + 3];
            }
        }

        return new ImageData(output, width, height);
    }

    /**
     * Create 1D Gaussian kernel
     */
    createGaussianKernel(radius) {
        const sigma = radius / 2;
        const size = radius * 2 + 1;
        const kernel = new Array(size);
        let sum = 0;

        for (let i = 0; i < size; i++) {
            const x = i - radius;
            kernel[i] = Math.exp(-(x * x) / (2 * sigma * sigma));
            sum += kernel[i];
        }

        // Normalize
        for (let i = 0; i < size; i++) {
            kernel[i] /= sum;
        }

        return kernel;
    }

    /**
     * Apply morphological operations to clean up regions
     * @param {ImageData} imageData - Quantized image data
     * @param {number} iterations - Number of erosion/dilation cycles
     * @returns {ImageData}
     */
    applyMorphology(imageData, iterations = 1) {
        let current = imageData;
        
        for (let i = 0; i < iterations; i++) {
            // Erosion followed by dilation (opening)
            current = this.erode(current);
            current = this.dilate(current);
        }
        
        return current;
    }

    /**
     * Erosion operation
     */
    erode(imageData) {
        const { width, height, data } = imageData;
        const output = new Uint8ClampedArray(data);
        
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                const idx = (y * width + x) * 4;
                
                // Find minimum in 3x3 neighborhood
                let minR = 255, minG = 255, minB = 255;
                
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nIdx = ((y + dy) * width + (x + dx)) * 4;
                        minR = Math.min(minR, data[nIdx]);
                        minG = Math.min(minG, data[nIdx + 1]);
                        minB = Math.min(minB, data[nIdx + 2]);
                    }
                }
                
                output[idx] = minR;
                output[idx + 1] = minG;
                output[idx + 2] = minB;
            }
        }
        
        return new ImageData(output, width, height);
    }

    /**
     * Dilation operation
     */
    dilate(imageData) {
        const { width, height, data } = imageData;
        const output = new Uint8ClampedArray(data);
        
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                const idx = (y * width + x) * 4;
                
                // Find maximum in 3x3 neighborhood
                let maxR = 0, maxG = 0, maxB = 0;
                
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nIdx = ((y + dy) * width + (x + dx)) * 4;
                        maxR = Math.max(maxR, data[nIdx]);
                        maxG = Math.max(maxG, data[nIdx + 1]);
                        maxB = Math.max(maxB, data[nIdx + 2]);
                    }
                }
                
                output[idx] = maxR;
                output[idx + 1] = maxG;
                output[idx + 2] = maxB;
            }
        }
        
        return new ImageData(output, width, height);
    }

    /**
     * Apply median filter for noise reduction
     */
    applyMedianFilter(imageData, radius = 1) {
        const { width, height, data } = imageData;
        const output = new Uint8ClampedArray(data);
        
        for (let y = radius; y < height - radius; y++) {
            for (let x = radius; x < width - radius; x++) {
                const rValues = [];
                const gValues = [];
                const bValues = [];
                
                for (let dy = -radius; dy <= radius; dy++) {
                    for (let dx = -radius; dx <= radius; dx++) {
                        const idx = ((y + dy) * width + (x + dx)) * 4;
                        rValues.push(data[idx]);
                        gValues.push(data[idx + 1]);
                        bValues.push(data[idx + 2]);
                    }
                }
                
                rValues.sort((a, b) => a - b);
                gValues.sort((a, b) => a - b);
                bValues.sort((a, b) => a - b);
                
                const mid = Math.floor(rValues.length / 2);
                const idx = (y * width + x) * 4;
                
                output[idx] = rValues[mid];
                output[idx + 1] = gValues[mid];
                output[idx + 2] = bValues[mid];
            }
        }
        
        return new ImageData(output, width, height);
    }

    /**
     * Adjust contrast and saturation
     * @param {ImageData} imageData 
     * @param {number} contrast - multiplier (1.0 = no change)
     * @param {number} saturation - multiplier (1.0 = no change)
     * @returns {ImageData}
     */
    adjustContrastSaturation(imageData, contrast = 1.0, saturation = 1.0) {
        const { width, height, data } = imageData;
        const output = new Uint8ClampedArray(data);
        
        for (let i = 0; i < data.length; i += 4) {
            let r = data[i];
            let g = data[i + 1];
            let b = data[i + 2];
            
            // Apply contrast
            r = ((r / 255 - 0.5) * contrast + 0.5) * 255;
            g = ((g / 255 - 0.5) * contrast + 0.5) * 255;
            b = ((b / 255 - 0.5) * contrast + 0.5) * 255;
            
            // Apply saturation
            const gray = 0.299 * r + 0.587 * g + 0.114 * b;
            r = gray + (r - gray) * saturation;
            g = gray + (g - gray) * saturation;
            b = gray + (b - gray) * saturation;
            
            output[i] = Math.max(0, Math.min(255, r));
            output[i + 1] = Math.max(0, Math.min(255, g));
            output[i + 2] = Math.max(0, Math.min(255, b));
            output[i + 3] = data[i + 3];
        }
        
        return new ImageData(output, width, height);
    }

    /**
     * Apply edge enhancement (sharpening)
     * @param {ImageData} imageData 
     * @param {number} strength - 0 to 1
     * @returns {ImageData}
     */
    sharpen(imageData, strength = 0.5) {
        const { width, height, data } = imageData;
        const output = new Uint8ClampedArray(data);
        
        // Unsharp mask kernel
        const kernel = [
            0, -strength, 0,
            -strength, 1 + 4 * strength, -strength,
            0, -strength, 0
        ];
        
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                let r = 0, g = 0, b = 0;
                let ki = 0;
                
                for (let ky = -1; ky <= 1; ky++) {
                    for (let kx = -1; kx <= 1; kx++) {
                        const idx = ((y + ky) * width + (x + kx)) * 4;
                        r += data[idx] * kernel[ki];
                        g += data[idx + 1] * kernel[ki];
                        b += data[idx + 2] * kernel[ki];
                        ki++;
                    }
                }
                
                const idx = (y * width + x) * 4;
                output[idx] = Math.max(0, Math.min(255, r));
                output[idx + 1] = Math.max(0, Math.min(255, g));
                output[idx + 2] = Math.max(0, Math.min(255, b));
            }
        }
        
        return new ImageData(output, width, height);
    }

    /**
     * Apply bilateral filter for edge-preserving smoothing
     * @param {ImageData} imageData 
     * @param {number} spatialSigma - spatial domain sigma
     * @param {number} rangeSigma - range domain sigma
     * @returns {ImageData}
     */
    bilateralFilter(imageData, spatialSigma = 3, rangeSigma = 30) {
        const { width, height, data } = imageData;
        const output = new Uint8ClampedArray(data);
        const radius = Math.ceil(spatialSigma * 2);
        
        for (let y = radius; y < height - radius; y++) {
            for (let x = radius; x < width - radius; x++) {
                const centerIdx = (y * width + x) * 4;
                const centerR = data[centerIdx];
                const centerG = data[centerIdx + 1];
                const centerB = data[centerIdx + 2];
                
                let sumR = 0, sumG = 0, sumB = 0, sumWeight = 0;
                
                for (let dy = -radius; dy <= radius; dy++) {
                    for (let dx = -radius; dx <= radius; dx++) {
                        const idx = ((y + dy) * width + (x + dx)) * 4;
                        const r = data[idx];
                        const g = data[idx + 1];
                        const b = data[idx + 2];
                        
                        // Spatial weight
                        const spatialDist = Math.sqrt(dx * dx + dy * dy);
                        const spatialWeight = Math.exp(-(spatialDist * spatialDist) / (2 * spatialSigma * spatialSigma));
                        
                        // Range weight (color difference)
                        const colorDist = Math.sqrt(
                            (r - centerR) ** 2 + 
                            (g - centerG) ** 2 + 
                            (b - centerB) ** 2
                        );
                        const rangeWeight = Math.exp(-(colorDist * colorDist) / (2 * rangeSigma * rangeSigma));
                        
                        const weight = spatialWeight * rangeWeight;
                        
                        sumR += r * weight;
                        sumG += g * weight;
                        sumB += b * weight;
                        sumWeight += weight;
                    }
                }
                
                output[centerIdx] = sumR / sumWeight;
                output[centerIdx + 1] = sumG / sumWeight;
                output[centerIdx + 2] = sumB / sumWeight;
            }
        }
        
        return new ImageData(output, width, height);
    }

    /**
     * Preprocess image based on detail level
     * @param {ImageData} imageData 
     * @param {string} detailLevel - 'very-low', 'low', 'medium', 'high', 'ultra'
     * @param {number} blurAmount - additional blur amount
     * @returns {ImageData}
     */
    preprocess(imageData, detailLevel = 'high', blurAmount = 0) {
        let processed = imageData;
        
        // Apply additional blur if specified
        if (blurAmount > 0) {
            processed = this.applyGaussianBlur(processed, blurAmount);
        }
        
        switch (detailLevel) {
            case 'very-low':
                // Very heavy blur for simple cartoon-like result
                processed = this.applyGaussianBlur(processed, 4);
                processed = this.applyMedianFilter(processed, 3);
                break;
            case 'low':
                // Heavy blur for simpler regions
                processed = this.applyGaussianBlur(processed, 3);
                processed = this.applyMedianFilter(processed, 2);
                break;
            case 'medium':
                // Moderate blur with edge preservation
                processed = this.bilateralFilter(processed, 2, 25);
                break;
            case 'high':
                // Light edge-preserving filter
                processed = this.bilateralFilter(processed, 1, 20);
                break;
            case 'ultra':
                // Minimal processing - maximum detail preservation
                // Just light bilateral filter to reduce noise while keeping edges
                processed = this.bilateralFilter(processed, 0.5, 15);
                // Enhance edges
                processed = this.sharpen(processed, 0.3);
                break;
        }
        
        return processed;
    }

    /**
     * Create canvas with image data
     */
    createCanvasFromImageData(imageData) {
        const canvas = document.createElement('canvas');
        canvas.width = imageData.width;
        canvas.height = imageData.height;
        const ctx = canvas.getContext('2d');
        ctx.putImageData(imageData, 0, 0);
        return canvas;
    }

    /**
     * Convert canvas to data URL
     */
    canvasToDataURL(canvas, format = 'image/png', quality = 1) {
        return canvas.toDataURL(format, quality);
    }

    /**
     * Create thumbnail from image
     */
    createThumbnail(img, size = 100) {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        let width = img.width;
        let height = img.height;
        
        if (width > height) {
            height = Math.round(height * size / width);
            width = size;
        } else {
            width = Math.round(width * size / height);
            height = size;
        }
        
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);
        
        return canvas.toDataURL('image/jpeg', 0.7);
    }
}

// Export for use in other modules
window.ImageProcessor = ImageProcessor;
