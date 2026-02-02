/**
 * Color Quantizer - K-means clustering for color quantization
 * Reduces the number of colors in an image to a specified palette
 */

class ColorQuantizer {
    constructor() {
        this.maxIterations = 20;
        this.convergenceThreshold = 1;
    }

    /**
     * Quantize colors in image data using K-means clustering
     * @param {ImageData} imageData - The image data to process
     * @param {number} numColors - Number of colors to reduce to
     * @param {function} progressCallback - Optional callback for progress updates
     * @returns {Object} - {quantizedData, palette}
     */
    async quantize(imageData, numColors, progressCallback = null) {
        const pixels = this.extractPixels(imageData);
        
        if (progressCallback) progressCallback(10, 'Ініціалізація кластерів...');
        
        // Initialize centroids using k-means++ for better initial placement
        let centroids = this.initializeCentroidsKMeansPlusPlus(pixels, numColors);
        
        if (progressCallback) progressCallback(20, 'Кластеризація кольорів...');
        
        // Run K-means iterations
        let assignments = new Array(pixels.length);
        let iteration = 0;
        let hasConverged = false;

        while (iteration < this.maxIterations && !hasConverged) {
            // Assign pixels to nearest centroid
            for (let i = 0; i < pixels.length; i++) {
                assignments[i] = this.findNearestCentroid(pixels[i], centroids);
            }

            // Calculate new centroids
            const newCentroids = this.calculateNewCentroids(pixels, assignments, numColors);
            
            // Check for convergence
            hasConverged = this.checkConvergence(centroids, newCentroids);
            centroids = newCentroids;
            
            iteration++;
            
            if (progressCallback) {
                const progress = 20 + Math.floor((iteration / this.maxIterations) * 40);
                progressCallback(progress, `Ітерація ${iteration}/${this.maxIterations}...`);
            }
            
            // Allow UI to update
            await this.sleep(0);
        }

        if (progressCallback) progressCallback(65, 'Застосування палітри...');

        // Create quantized image data
        const quantizedData = this.applyQuantization(imageData, pixels, assignments, centroids);
        
        // Create palette with color info
        const palette = this.createPalette(centroids, pixels, assignments);

        if (progressCallback) progressCallback(70, 'Квантування завершено');

        return {
            quantizedData,
            palette,
            assignments,
            centroids
        };
    }

    /**
     * Extract RGB pixels from image data
     */
    extractPixels(imageData) {
        const pixels = [];
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            pixels.push({
                r: data[i],
                g: data[i + 1],
                b: data[i + 2],
                index: i / 4
            });
        }
        
        return pixels;
    }

    /**
     * Initialize centroids using K-means++ algorithm
     */
    initializeCentroidsKMeansPlusPlus(pixels, k) {
        const centroids = [];
        const usedIndices = new Set();

        // Choose first centroid randomly
        const firstIndex = Math.floor(Math.random() * pixels.length);
        centroids.push({ ...pixels[firstIndex] });
        usedIndices.add(firstIndex);

        // Choose remaining centroids
        for (let i = 1; i < k; i++) {
            const distances = pixels.map((pixel, idx) => {
                if (usedIndices.has(idx)) return 0;
                
                let minDist = Infinity;
                for (const centroid of centroids) {
                    const dist = this.colorDistance(pixel, centroid);
                    minDist = Math.min(minDist, dist);
                }
                return minDist * minDist;
            });

            // Calculate cumulative probabilities
            const totalDist = distances.reduce((a, b) => a + b, 0);
            if (totalDist === 0) break;

            const threshold = Math.random() * totalDist;
            let cumulative = 0;
            
            for (let j = 0; j < pixels.length; j++) {
                cumulative += distances[j];
                if (cumulative >= threshold && !usedIndices.has(j)) {
                    centroids.push({ ...pixels[j] });
                    usedIndices.add(j);
                    break;
                }
            }
        }

        // Fill remaining centroids if needed
        while (centroids.length < k) {
            const idx = Math.floor(Math.random() * pixels.length);
            if (!usedIndices.has(idx)) {
                centroids.push({ ...pixels[idx] });
                usedIndices.add(idx);
            }
        }

        return centroids;
    }

    /**
     * Find the nearest centroid for a pixel
     */
    findNearestCentroid(pixel, centroids) {
        let minDist = Infinity;
        let nearestIdx = 0;

        for (let i = 0; i < centroids.length; i++) {
            const dist = this.colorDistance(pixel, centroids[i]);
            if (dist < minDist) {
                minDist = dist;
                nearestIdx = i;
            }
        }

        return nearestIdx;
    }

    /**
     * Calculate Euclidean distance between two colors
     */
    colorDistance(c1, c2) {
        const dr = c1.r - c2.r;
        const dg = c1.g - c2.g;
        const db = c1.b - c2.b;
        return Math.sqrt(dr * dr + dg * dg + db * db);
    }

    /**
     * Calculate new centroids based on current assignments
     */
    calculateNewCentroids(pixels, assignments, k) {
        const sums = Array(k).fill(null).map(() => ({ r: 0, g: 0, b: 0, count: 0 }));

        for (let i = 0; i < pixels.length; i++) {
            const cluster = assignments[i];
            sums[cluster].r += pixels[i].r;
            sums[cluster].g += pixels[i].g;
            sums[cluster].b += pixels[i].b;
            sums[cluster].count++;
        }

        return sums.map((sum, idx) => {
            if (sum.count === 0) {
                // If cluster is empty, reinitialize with random pixel
                const randomPixel = pixels[Math.floor(Math.random() * pixels.length)];
                return { r: randomPixel.r, g: randomPixel.g, b: randomPixel.b };
            }
            return {
                r: Math.round(sum.r / sum.count),
                g: Math.round(sum.g / sum.count),
                b: Math.round(sum.b / sum.count)
            };
        });
    }

    /**
     * Check if centroids have converged
     */
    checkConvergence(oldCentroids, newCentroids) {
        for (let i = 0; i < oldCentroids.length; i++) {
            if (this.colorDistance(oldCentroids[i], newCentroids[i]) > this.convergenceThreshold) {
                return false;
            }
        }
        return true;
    }

    /**
     * Apply quantization to create new image data
     */
    applyQuantization(originalData, pixels, assignments, centroids) {
        const newData = new ImageData(
            new Uint8ClampedArray(originalData.data),
            originalData.width,
            originalData.height
        );

        for (let i = 0; i < pixels.length; i++) {
            const centroid = centroids[assignments[i]];
            const idx = i * 4;
            newData.data[idx] = centroid.r;
            newData.data[idx + 1] = centroid.g;
            newData.data[idx + 2] = centroid.b;
            // Keep original alpha
        }

        return newData;
    }

    /**
     * Create color palette with additional info
     * Note: palette is NOT sorted to maintain colorIndex alignment with regions
     */
    createPalette(centroids, pixels, assignments) {
        const counts = new Array(centroids.length).fill(0);
        
        for (const assignment of assignments) {
            counts[assignment]++;
        }

        // Create palette WITHOUT sorting to maintain colorIndex alignment
        const palette = centroids.map((centroid, idx) => ({
            number: idx + 1,
            colorIndex: idx,
            r: centroid.r,
            g: centroid.g,
            b: centroid.b,
            hex: this.rgbToHex(centroid.r, centroid.g, centroid.b),
            pixelCount: counts[idx],
            percentage: (counts[idx] / pixels.length * 100).toFixed(1)
        }));

        return palette;
    }

    /**
     * Convert RGB to HEX
     */
    rgbToHex(r, g, b) {
        return '#' + [r, g, b].map(x => {
            const hex = x.toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        }).join('').toUpperCase();
    }

    /**
     * Helper function for async sleep
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Get color name approximation (basic)
     */
    getColorName(r, g, b) {
        const colors = [
            { name: 'Чорний', r: 0, g: 0, b: 0 },
            { name: 'Білий', r: 255, g: 255, b: 255 },
            { name: 'Червоний', r: 255, g: 0, b: 0 },
            { name: 'Зелений', r: 0, g: 255, b: 0 },
            { name: 'Синій', r: 0, g: 0, b: 255 },
            { name: 'Жовтий', r: 255, g: 255, b: 0 },
            { name: 'Блакитний', r: 0, g: 255, b: 255 },
            { name: 'Пурпурний', r: 255, g: 0, b: 255 },
            { name: 'Сірий', r: 128, g: 128, b: 128 },
            { name: 'Помаранчевий', r: 255, g: 165, b: 0 },
            { name: 'Рожевий', r: 255, g: 192, b: 203 },
            { name: 'Коричневий', r: 139, g: 69, b: 19 },
            { name: 'Бежевий', r: 245, g: 245, b: 220 },
            { name: 'Оливковий', r: 128, g: 128, b: 0 },
            { name: 'Темно-синій', r: 0, g: 0, b: 139 },
            { name: 'Бірюзовий', r: 64, g: 224, b: 208 }
        ];

        let minDist = Infinity;
        let closestName = 'Колір';

        for (const color of colors) {
            const dist = this.colorDistance({ r, g, b }, color);
            if (dist < minDist) {
                minDist = dist;
                closestName = color.name;
            }
        }

        return closestName;
    }
}

// Export for use in other modules
window.ColorQuantizer = ColorQuantizer;
