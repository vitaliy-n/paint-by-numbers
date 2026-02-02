/**
 * Region Detector - Detects and labels connected regions in quantized image
 * Uses flood fill algorithm for region segmentation
 */

class RegionDetector {
    constructor() {
        this.regions = [];
        this.labelMap = null;
        this.width = 0;
        this.height = 0;
    }

    /**
     * Detect all regions in the quantized image
     * @param {ImageData} imageData - Quantized image data
     * @param {Array} palette - Color palette from quantizer
     * @param {number} minRegionSize - Minimum region size in pixels
     * @param {number} edgeSensitivity - Edge detection sensitivity (10-100)
     * @param {function} progressCallback - Progress callback
     * @returns {Object} - {regions, labelMap, boundaryMap}
     */
    async detectRegions(imageData, palette, minRegionSize = 50, edgeSensitivity = 50, progressCallback = null) {
        this.width = imageData.width;
        this.height = imageData.height;
        this.edgeSensitivity = edgeSensitivity;
        const data = imageData.data;
        
        if (progressCallback) progressCallback(72, 'Виявлення областей...');

        // Create color index map
        const colorIndexMap = this.createColorIndexMap(data, palette);
        
        // Initialize label map
        this.labelMap = new Int32Array(this.width * this.height).fill(-1);
        this.regions = [];
        
        let currentLabel = 0;

        // Find all connected regions using flood fill with 8-connectivity for better detail
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const idx = y * this.width + x;
                
                if (this.labelMap[idx] === -1) {
                    const colorIndex = colorIndexMap[idx];
                    const region = this.floodFill8(x, y, colorIndex, currentLabel, colorIndexMap);
                    
                    if (region.pixels.length > 0) {
                        region.colorIndex = colorIndex;
                        region.color = palette[colorIndex];
                        region.label = currentLabel;
                        this.regions.push(region);
                        currentLabel++;
                    }
                }
            }
            
            // Update progress periodically
            if (progressCallback && y % 100 === 0) {
                const progress = 72 + Math.floor((y / this.height) * 8);
                progressCallback(progress, `Сканування ${y}/${this.height}...`);
                await this.sleep(0);
            }
        }

        if (progressCallback) progressCallback(80, 'Об\'єднання малих областей...');

        // Merge small regions - adaptive based on edge sensitivity
        const adaptiveMinSize = Math.max(3, Math.floor(minRegionSize * (100 - edgeSensitivity) / 100));
        await this.mergeSmallRegions(adaptiveMinSize, colorIndexMap, progressCallback);

        if (progressCallback) progressCallback(88, 'Виявлення контурів...');

        // Detect boundaries with enhanced edge detection
        const boundaryMap = this.detectBoundariesEnhanced(edgeSensitivity);

        if (progressCallback) progressCallback(90, `Областей: ${this.regions.length}`);

        return {
            regions: this.regions,
            labelMap: this.labelMap,
            boundaryMap,
            colorIndexMap
        };
    }

    /**
     * Create a map of color indices for each pixel
     */
    createColorIndexMap(data, palette) {
        const map = new Uint8Array(this.width * this.height);
        
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            
            // Find matching palette color
            let minDist = Infinity;
            let colorIdx = 0;
            
            for (let j = 0; j < palette.length; j++) {
                const dr = r - palette[j].r;
                const dg = g - palette[j].g;
                const db = b - palette[j].b;
                const dist = dr * dr + dg * dg + db * db;
                
                if (dist < minDist) {
                    minDist = dist;
                    colorIdx = j;
                }
            }
            
            map[i / 4] = colorIdx;
        }
        
        return map;
    }

    /**
     * Flood fill algorithm with 4-connectivity
     */
    floodFill(startX, startY, targetColor, label, colorIndexMap) {
        const pixels = [];
        const stack = [[startX, startY]];
        let minX = startX, maxX = startX;
        let minY = startY, maxY = startY;
        let sumX = 0, sumY = 0;

        while (stack.length > 0) {
            const [x, y] = stack.pop();
            const idx = y * this.width + x;

            if (x < 0 || x >= this.width || y < 0 || y >= this.height) continue;
            if (this.labelMap[idx] !== -1) continue;
            if (colorIndexMap[idx] !== targetColor) continue;

            this.labelMap[idx] = label;
            pixels.push({ x, y, idx });

            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
            sumX += x;
            sumY += y;

            stack.push([x + 1, y]);
            stack.push([x - 1, y]);
            stack.push([x, y + 1]);
            stack.push([x, y - 1]);
        }

        return {
            pixels,
            bounds: { minX, maxX, minY, maxY },
            centroid: pixels.length > 0 ? {
                x: Math.round(sumX / pixels.length),
                y: Math.round(sumY / pixels.length)
            } : { x: startX, y: startY },
            area: pixels.length
        };
    }

    /**
     * Flood fill algorithm with 8-connectivity for better detail preservation
     */
    floodFill8(startX, startY, targetColor, label, colorIndexMap) {
        const pixels = [];
        const stack = [[startX, startY]];
        let minX = startX, maxX = startX;
        let minY = startY, maxY = startY;
        let sumX = 0, sumY = 0;

        // 8-connectivity offsets
        const offsets = [
            [1, 0], [-1, 0], [0, 1], [0, -1],
            [1, 1], [-1, -1], [1, -1], [-1, 1]
        ];

        while (stack.length > 0) {
            const [x, y] = stack.pop();
            const idx = y * this.width + x;

            if (x < 0 || x >= this.width || y < 0 || y >= this.height) continue;
            if (this.labelMap[idx] !== -1) continue;
            if (colorIndexMap[idx] !== targetColor) continue;

            this.labelMap[idx] = label;
            pixels.push({ x, y, idx });

            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
            sumX += x;
            sumY += y;

            // Add all 8 neighbors
            for (const [dx, dy] of offsets) {
                stack.push([x + dx, y + dy]);
            }
        }

        return {
            pixels,
            bounds: { minX, maxX, minY, maxY },
            centroid: pixels.length > 0 ? {
                x: Math.round(sumX / pixels.length),
                y: Math.round(sumY / pixels.length)
            } : { x: startX, y: startY },
            area: pixels.length
        };
    }

    /**
     * Enhanced boundary detection with sensitivity control
     */
    detectBoundariesEnhanced(sensitivity = 50) {
        const boundaryMap = new Uint8Array(this.width * this.height);
        const threshold = sensitivity / 100;
        
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const idx = y * this.width + x;
                const currentLabel = this.labelMap[idx];
                
                let isBoundary = false;
                let neighborCount = 0;
                let differentCount = 0;
                
                // Check 8-connected neighbors for more accurate boundaries
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (dx === 0 && dy === 0) continue;
                        
                        const nx = x + dx;
                        const ny = y + dy;
                        
                        if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                            neighborCount++;
                            if (this.labelMap[ny * this.width + nx] !== currentLabel) {
                                differentCount++;
                            }
                        }
                    }
                }
                
                // Determine if boundary based on sensitivity
                if (differentCount > 0) {
                    const ratio = differentCount / neighborCount;
                    isBoundary = ratio >= (1 - threshold) * 0.125;
                }
                
                boundaryMap[idx] = isBoundary ? 1 : 0;
            }
        }
        
        return boundaryMap;
    }

    /**
     * Merge small regions with their nearest neighbor of same color
     */
    async mergeSmallRegions(minSize, colorIndexMap, progressCallback) {
        let changed = true;
        let iterations = 0;
        const maxIterations = 10;

        while (changed && iterations < maxIterations) {
            changed = false;
            iterations++;

            for (let i = this.regions.length - 1; i >= 0; i--) {
                const region = this.regions[i];
                
                if (region.area < minSize) {
                    // Find neighboring regions
                    const neighbors = this.findNeighboringRegions(region);
                    
                    if (neighbors.length > 0) {
                        // Find the best neighbor (same color preferred, then largest)
                        let bestNeighbor = null;
                        let bestScore = -1;

                        for (const neighborLabel of neighbors) {
                            const neighbor = this.regions.find(r => r.label === neighborLabel);
                            if (!neighbor) continue;

                            let score = neighbor.area;
                            if (neighbor.colorIndex === region.colorIndex) {
                                score += 1000000; // Prefer same color
                            }

                            if (score > bestScore) {
                                bestScore = score;
                                bestNeighbor = neighbor;
                            }
                        }

                        if (bestNeighbor) {
                            // Merge region into neighbor
                            this.mergeRegions(region, bestNeighbor);
                            this.regions.splice(i, 1);
                            changed = true;
                        }
                    }
                }
            }

            if (progressCallback) {
                progressCallback(82 + iterations, `Об'єднання малих областей (ітерація ${iterations})...`);
                await this.sleep(0);
            }
        }

        // Re-assign labels
        this.regions.forEach((region, idx) => {
            const oldLabel = region.label;
            region.label = idx;
            
            for (const pixel of region.pixels) {
                this.labelMap[pixel.idx] = idx;
            }
        });
    }

    /**
     * Find all regions that neighbor a given region
     */
    findNeighboringRegions(region) {
        const neighbors = new Set();
        
        for (const pixel of region.pixels) {
            const { x, y } = pixel;
            
            // Check 4-connected neighbors
            const offsets = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            
            for (const [dx, dy] of offsets) {
                const nx = x + dx;
                const ny = y + dy;
                
                if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                    const neighborLabel = this.labelMap[ny * this.width + nx];
                    if (neighborLabel !== -1 && neighborLabel !== region.label) {
                        neighbors.add(neighborLabel);
                    }
                }
            }
        }
        
        return Array.from(neighbors);
    }

    /**
     * Merge source region into target region
     */
    mergeRegions(source, target) {
        // Add pixels from source to target
        for (const pixel of source.pixels) {
            target.pixels.push(pixel);
            this.labelMap[pixel.idx] = target.label;
        }

        // Update bounds
        target.bounds.minX = Math.min(target.bounds.minX, source.bounds.minX);
        target.bounds.maxX = Math.max(target.bounds.maxX, source.bounds.maxX);
        target.bounds.minY = Math.min(target.bounds.minY, source.bounds.minY);
        target.bounds.maxY = Math.max(target.bounds.maxY, source.bounds.maxY);

        // Recalculate centroid
        let sumX = 0, sumY = 0;
        for (const pixel of target.pixels) {
            sumX += pixel.x;
            sumY += pixel.y;
        }
        target.centroid = {
            x: Math.round(sumX / target.pixels.length),
            y: Math.round(sumY / target.pixels.length)
        };

        // Update area
        target.area = target.pixels.length;
    }

    /**
     * Detect boundaries between regions
     * @returns {Uint8Array} - Boundary map (1 for boundary, 0 for interior)
     */
    detectBoundaries() {
        const boundaryMap = new Uint8Array(this.width * this.height);
        
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const idx = y * this.width + x;
                const currentLabel = this.labelMap[idx];
                
                // Check if any neighbor has different label
                let isBoundary = false;
                
                // Check 4-connected neighbors
                if (x > 0 && this.labelMap[idx - 1] !== currentLabel) isBoundary = true;
                if (x < this.width - 1 && this.labelMap[idx + 1] !== currentLabel) isBoundary = true;
                if (y > 0 && this.labelMap[idx - this.width] !== currentLabel) isBoundary = true;
                if (y < this.height - 1 && this.labelMap[idx + this.width] !== currentLabel) isBoundary = true;
                
                boundaryMap[idx] = isBoundary ? 1 : 0;
            }
        }
        
        return boundaryMap;
    }

    /**
     * Get regions grouped by color
     */
    getRegionsByColor() {
        const byColor = {};
        
        for (const region of this.regions) {
            const colorIdx = region.colorIndex;
            if (!byColor[colorIdx]) {
                byColor[colorIdx] = [];
            }
            byColor[colorIdx].push(region);
        }
        
        return byColor;
    }

    /**
     * Get the dominant region at a specific point
     */
    getRegionAt(x, y) {
        if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
            return null;
        }
        
        const label = this.labelMap[y * this.width + x];
        return this.regions.find(r => r.label === label);
    }

    /**
     * Calculate optimal number placement for each region
     */
    calculateNumberPlacements() {
        return this.regions.map(region => {
            // Find the best position for the number
            const placement = this.findBestNumberPosition(region);
            return {
                ...region,
                numberPosition: placement.position,
                needsArrow: placement.needsArrow,
                arrowTarget: placement.arrowTarget
            };
        });
    }

    /**
     * Find the best position to place a number within a region
     */
    findBestNumberPosition(region) {
        // Start with centroid
        let bestPos = { ...region.centroid };
        const centroidIdx = region.centroid.y * this.width + region.centroid.x;
        
        // Check if centroid is inside the region
        if (this.labelMap[centroidIdx] === region.label) {
            // Find distance to nearest boundary
            const distToBoundary = this.distanceToNearestBoundary(bestPos.x, bestPos.y, region.label);
            
            if (distToBoundary >= 8) {
                return { position: bestPos, needsArrow: false };
            }
        }

        // Find the interior point with maximum distance to boundary
        let maxDist = 0;
        
        for (const pixel of region.pixels) {
            const dist = this.distanceToNearestBoundary(pixel.x, pixel.y, region.label);
            if (dist > maxDist) {
                maxDist = dist;
                bestPos = { x: pixel.x, y: pixel.y };
            }
        }

        // If region is too small, place number outside with arrow
        if (maxDist < 5 && region.area < 100) {
            const outsidePos = this.findOutsidePosition(region);
            return {
                position: outsidePos,
                needsArrow: true,
                arrowTarget: region.centroid
            };
        }

        return { position: bestPos, needsArrow: false };
    }

    /**
     * Calculate distance to nearest boundary pixel
     */
    distanceToNearestBoundary(x, y, label) {
        let minDist = Infinity;
        const searchRadius = 20;

        for (let dy = -searchRadius; dy <= searchRadius; dy++) {
            for (let dx = -searchRadius; dx <= searchRadius; dx++) {
                const nx = x + dx;
                const ny = y + dy;

                if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                    const idx = ny * this.width + nx;
                    
                    if (this.labelMap[idx] !== label) {
                        const dist = Math.sqrt(dx * dx + dy * dy);
                        minDist = Math.min(minDist, dist);
                    }
                }
            }
        }

        return minDist;
    }

    /**
     * Find a position outside the region for number placement
     */
    findOutsidePosition(region) {
        const { centroid, bounds } = region;
        
        // Try positions around the region
        const positions = [
            { x: bounds.maxX + 15, y: centroid.y },
            { x: bounds.minX - 15, y: centroid.y },
            { x: centroid.x, y: bounds.maxY + 15 },
            { x: centroid.x, y: bounds.minY - 15 }
        ];

        // Find first valid position
        for (const pos of positions) {
            if (pos.x >= 0 && pos.x < this.width && pos.y >= 0 && pos.y < this.height) {
                return pos;
            }
        }

        return { x: bounds.maxX + 10, y: centroid.y };
    }

    /**
     * Helper sleep function
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Export for use in other modules
window.RegionDetector = RegionDetector;
