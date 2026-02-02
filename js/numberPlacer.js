/**
 * Number Placer - Places numbers in regions and renders the final output
 */

class NumberPlacer {
    constructor() {
        this.fontSizes = {
            tiny: 5,
            small: 7,
            medium: 9,
            large: 12
        };
        this.currentFontSize = 'small';
    }

    /**
     * Render the paint-by-numbers result
     * @param {Object} options - Rendering options
     * @returns {Object} - {coloredCanvas, bwCanvas}
     */
    render(options) {
        const {
            width,
            height,
            regions,
            palette,
            boundaryMap,
            labelMap,
            colorIndexMap,
            contourThickness = 2,
            fontSize = 'medium',
            showNumbers = true,
            showColored = true
        } = options;

        this.currentFontSize = fontSize;
        
        // Create canvases
        const coloredCanvas = document.createElement('canvas');
        coloredCanvas.width = width;
        coloredCanvas.height = height;
        const coloredCtx = coloredCanvas.getContext('2d');

        const bwCanvas = document.createElement('canvas');
        bwCanvas.width = width;
        bwCanvas.height = height;
        const bwCtx = bwCanvas.getContext('2d');

        // Render colored version
        if (showColored) {
            this.renderColored(coloredCtx, width, height, regions, palette, boundaryMap, labelMap, contourThickness);
        }

        // Render B&W version
        this.renderBW(bwCtx, width, height, regions, palette, boundaryMap, labelMap, contourThickness);

        // Add numbers if needed
        if (showNumbers) {
            const placements = this.calculatePlacements(regions, palette, width, height);
            
            if (showColored) {
                this.drawNumbers(coloredCtx, placements, palette, true);
            }
            this.drawNumbers(bwCtx, placements, palette, false);
        }

        return { coloredCanvas, bwCanvas };
    }

    /**
     * Render colored version with regions filled
     */
    renderColored(ctx, width, height, regions, palette, boundaryMap, labelMap, contourThickness) {
        // Fill background white
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, width, height);

        // Create image data for efficient pixel manipulation
        const imageData = ctx.createImageData(width, height);
        const data = imageData.data;

        // Fill regions with colors
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = y * width + x;
                const pixelIdx = idx * 4;
                const label = labelMap[idx];
                
                if (label >= 0 && label < regions.length) {
                    const region = regions[label];
                    if (region && region.color) {
                        data[pixelIdx] = region.color.r;
                        data[pixelIdx + 1] = region.color.g;
                        data[pixelIdx + 2] = region.color.b;
                        data[pixelIdx + 3] = 255;
                    }
                } else {
                    data[pixelIdx] = 255;
                    data[pixelIdx + 1] = 255;
                    data[pixelIdx + 2] = 255;
                    data[pixelIdx + 3] = 255;
                }
            }
        }

        ctx.putImageData(imageData, 0, 0);

        // Draw contours
        this.drawContours(ctx, width, height, boundaryMap, contourThickness, '#333333');
    }

    /**
     * Render black and white version
     */
    renderBW(ctx, width, height, regions, palette, boundaryMap, labelMap, contourThickness) {
        // Fill background white
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, width, height);

        // Draw contours only
        this.drawContours(ctx, width, height, boundaryMap, contourThickness, '#000000');
    }

    /**
     * Draw contours on canvas with high quality
     */
    drawContours(ctx, width, height, boundaryMap, thickness, color) {
        // Enable antialiasing for smooth lines
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        
        if (thickness <= 1) {
            // For thin lines, use pixel-perfect rendering
            ctx.strokeStyle = color;
            ctx.lineWidth = thickness;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            
            // Draw as connected path segments for smoother result
            ctx.beginPath();
            
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const idx = y * width + x;
                    
                    if (boundaryMap[idx] === 1) {
                        // Check if we can draw a horizontal or vertical line
                        let hasRight = x + 1 < width && boundaryMap[idx + 1] === 1;
                        let hasDown = y + 1 < height && boundaryMap[idx + width] === 1;
                        
                        if (hasRight) {
                            ctx.moveTo(x + 0.5, y + 0.5);
                            ctx.lineTo(x + 1.5, y + 0.5);
                        }
                        if (hasDown) {
                            ctx.moveTo(x + 0.5, y + 0.5);
                            ctx.lineTo(x + 0.5, y + 1.5);
                        }
                        if (!hasRight && !hasDown) {
                            // Single pixel
                            ctx.fillRect(x, y, thickness, thickness);
                        }
                    }
                }
            }
            
            ctx.stroke();
        } else {
            // For thicker lines
            ctx.fillStyle = color;
            const offset = thickness / 2;
            
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const idx = y * width + x;
                    
                    if (boundaryMap[idx] === 1) {
                        ctx.fillRect(x - offset + 0.5, y - offset + 0.5, thickness, thickness);
                    }
                }
            }
        }
    }

    /**
     * Calculate number placements for all regions
     */
    calculatePlacements(regions, palette, width, height) {
        const placements = [];
        const occupiedAreas = [];

        // Sort regions by area (larger first for better placement)
        const sortedRegions = [...regions].sort((a, b) => b.area - a.area);

        for (const region of sortedRegions) {
            const colorNumber = this.getColorNumber(region.colorIndex, palette);
            const placement = this.findBestPlacement(region, colorNumber, width, height, occupiedAreas);
            
            if (placement) {
                placements.push({
                    ...placement,
                    colorIndex: region.colorIndex,
                    number: colorNumber,
                    region
                });

                // Mark area as occupied
                occupiedAreas.push({
                    x: placement.x,
                    y: placement.y,
                    width: placement.textWidth,
                    height: placement.textHeight
                });
            }
        }

        return placements;
    }

    /**
     * Get color number from palette
     */
    getColorNumber(colorIndex, palette) {
        // Palette is indexed by colorIndex, so direct access works
        if (colorIndex >= 0 && colorIndex < palette.length) {
            return palette[colorIndex].number;
        }
        return colorIndex + 1;
    }

    /**
     * Find the best placement for a number in a region
     */
    findBestPlacement(region, number, width, height, occupiedAreas) {
        const fontSize = this.fontSizes[this.currentFontSize];
        const numberStr = String(number);
        const textWidth = numberStr.length * fontSize * 0.7;
        const textHeight = fontSize;

        // Try centroid first
        let bestPos = null;
        let bestScore = -Infinity;

        // Generate candidate positions
        const candidates = this.generateCandidates(region, width, height);

        for (const pos of candidates) {
            // Check if position is inside region
            if (!this.isInsideRegion(pos.x, pos.y, region)) {
                continue;
            }

            // Check overlap with existing numbers
            const overlaps = this.checkOverlap(pos.x, pos.y, textWidth, textHeight, occupiedAreas);
            if (overlaps) {
                continue;
            }

            // Calculate score based on distance from boundary
            const boundaryDist = this.distanceToBoundary(pos.x, pos.y, region);
            const centerDist = Math.sqrt(
                Math.pow(pos.x - region.centroid.x, 2) + 
                Math.pow(pos.y - region.centroid.y, 2)
            );

            // Prefer positions far from boundary and close to center
            const score = boundaryDist * 2 - centerDist * 0.5;

            if (score > bestScore) {
                bestScore = score;
                bestPos = pos;
            }
        }

        // If no valid position inside, try outside with arrow
        if (!bestPos && region.area < 200) {
            const outsidePos = this.findOutsidePosition(region, width, height, occupiedAreas, textWidth, textHeight);
            if (outsidePos) {
                return {
                    x: outsidePos.x,
                    y: outsidePos.y,
                    textWidth,
                    textHeight,
                    needsArrow: true,
                    arrowTarget: region.centroid
                };
            }
        }

        if (bestPos) {
            return {
                x: bestPos.x,
                y: bestPos.y,
                textWidth,
                textHeight,
                needsArrow: false
            };
        }

        // Fallback to centroid
        return {
            x: region.centroid.x,
            y: region.centroid.y,
            textWidth,
            textHeight,
            needsArrow: false
        };
    }

    /**
     * Generate candidate positions within region
     */
    generateCandidates(region, width, height) {
        const candidates = [];
        const { bounds, centroid, pixels } = region;

        // Add centroid
        candidates.push(centroid);

        // Sample points within bounds
        const stepX = Math.max(1, Math.floor((bounds.maxX - bounds.minX) / 5));
        const stepY = Math.max(1, Math.floor((bounds.maxY - bounds.minY) / 5));

        for (let y = bounds.minY; y <= bounds.maxY; y += stepY) {
            for (let x = bounds.minX; x <= bounds.maxX; x += stepX) {
                candidates.push({ x, y });
            }
        }

        // Sample from actual pixels (for accuracy)
        const sampleRate = Math.max(1, Math.floor(pixels.length / 20));
        for (let i = 0; i < pixels.length; i += sampleRate) {
            candidates.push({ x: pixels[i].x, y: pixels[i].y });
        }

        return candidates;
    }

    /**
     * Check if point is inside region using pixel set for O(1) lookup
     */
    isInsideRegion(x, y, region) {
        // Create pixel set on demand for faster lookup
        if (!region.pixelSet) {
            region.pixelSet = new Set();
            for (const p of region.pixels) {
                region.pixelSet.add(`${p.x},${p.y}`);
            }
        }
        return region.pixelSet.has(`${Math.round(x)},${Math.round(y)}`);
    }

    /**
     * Calculate distance to region boundary
     */
    distanceToBoundary(x, y, region) {
        let minDist = Infinity;
        const { bounds } = region;

        // Quick check against bounds
        const distToLeft = x - bounds.minX;
        const distToRight = bounds.maxX - x;
        const distToTop = y - bounds.minY;
        const distToBottom = bounds.maxY - y;

        return Math.min(distToLeft, distToRight, distToTop, distToBottom);
    }

    /**
     * Check if area overlaps with occupied areas
     */
    checkOverlap(x, y, width, height, occupiedAreas) {
        const padding = 2;
        const left = x - width / 2 - padding;
        const right = x + width / 2 + padding;
        const top = y - height / 2 - padding;
        const bottom = y + height / 2 + padding;

        for (const area of occupiedAreas) {
            const aLeft = area.x - area.width / 2;
            const aRight = area.x + area.width / 2;
            const aTop = area.y - area.height / 2;
            const aBottom = area.y + area.height / 2;

            if (!(right < aLeft || left > aRight || bottom < aTop || top > aBottom)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Find position outside region for arrow placement
     */
    findOutsidePosition(region, width, height, occupiedAreas, textWidth, textHeight) {
        const { centroid, bounds } = region;
        const offset = 20;

        const candidates = [
            { x: bounds.maxX + offset, y: centroid.y },
            { x: bounds.minX - offset, y: centroid.y },
            { x: centroid.x, y: bounds.maxY + offset },
            { x: centroid.x, y: bounds.minY - offset }
        ];

        for (const pos of candidates) {
            if (pos.x < textWidth / 2 || pos.x > width - textWidth / 2) continue;
            if (pos.y < textHeight / 2 || pos.y > height - textHeight / 2) continue;

            if (!this.checkOverlap(pos.x, pos.y, textWidth, textHeight, occupiedAreas)) {
                return pos;
            }
        }

        return null;
    }

    /**
     * Draw numbers on canvas
     */
    drawNumbers(ctx, placements, palette, isColored) {
        const fontSize = this.fontSizes[this.currentFontSize];
        
        ctx.font = `bold ${fontSize}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (const placement of placements) {
            const { x, y, number, needsArrow, arrowTarget, colorIndex } = placement;

            // Draw arrow if needed
            if (needsArrow && arrowTarget) {
                ctx.strokeStyle = isColored ? '#666666' : '#000000';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(arrowTarget.x, arrowTarget.y);
                ctx.stroke();

                // Draw arrowhead
                const angle = Math.atan2(arrowTarget.y - y, arrowTarget.x - x);
                const arrowSize = 4;
                ctx.beginPath();
                ctx.moveTo(arrowTarget.x, arrowTarget.y);
                ctx.lineTo(
                    arrowTarget.x - arrowSize * Math.cos(angle - Math.PI / 6),
                    arrowTarget.y - arrowSize * Math.sin(angle - Math.PI / 6)
                );
                ctx.lineTo(
                    arrowTarget.x - arrowSize * Math.cos(angle + Math.PI / 6),
                    arrowTarget.y - arrowSize * Math.sin(angle + Math.PI / 6)
                );
                ctx.closePath();
                ctx.fillStyle = isColored ? '#666666' : '#000000';
                ctx.fill();
            }

            // Get contrasting color for text
            let textColor = '#000000';
            let bgColor = 'rgba(255, 255, 255, 0.8)';

            if (isColored && palette[colorIndex]) {
                const color = palette[colorIndex];
                const luminance = (0.299 * color.r + 0.587 * color.g + 0.114 * color.b) / 255;
                textColor = luminance > 0.5 ? '#000000' : '#FFFFFF';
                bgColor = luminance > 0.5 ? 'rgba(255, 255, 255, 0.7)' : 'rgba(0, 0, 0, 0.5)';
            }

            // Draw background for number - minimal padding for small numbers
            const textWidth = ctx.measureText(String(number)).width;
            const padding = fontSize < 8 ? 1 : 2;
            
            // Only draw background if font is large enough
            if (fontSize >= 6) {
                ctx.fillStyle = bgColor;
                ctx.fillRect(
                    x - textWidth / 2 - padding,
                    y - fontSize / 2 - padding,
                    textWidth + padding * 2,
                    fontSize + padding * 2
                );
            }

            // Draw number with appropriate weight
            ctx.fillStyle = textColor;
            ctx.font = `${fontSize < 7 ? 'normal' : 'bold'} ${fontSize}px Arial, sans-serif`;
            ctx.fillText(String(number), x, y);
        }
    }

    /**
     * Create palette image
     */
    createPaletteImage(palette, width = 800) {
        const itemsPerRow = 5;
        const itemWidth = width / itemsPerRow;
        const itemHeight = 80;
        const rows = Math.ceil(palette.length / itemsPerRow);
        const height = rows * itemHeight + 60;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        // Title
        ctx.fillStyle = '#333333';
        ctx.font = 'bold 24px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Палітра кольорів', width / 2, 35);

        // Draw palette items
        for (let i = 0; i < palette.length; i++) {
            const color = palette[i];
            const row = Math.floor(i / itemsPerRow);
            const col = i % itemsPerRow;
            const x = col * itemWidth + 10;
            const y = row * itemHeight + 60;

            // Color swatch
            ctx.fillStyle = color.hex;
            ctx.fillRect(x, y, 50, 50);
            ctx.strokeStyle = '#cccccc';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, 50, 50);

            // Number
            ctx.fillStyle = '#333333';
            ctx.font = 'bold 18px Arial, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(String(color.number), x + 60, y + 20);

            // HEX code
            ctx.font = '12px monospace';
            ctx.fillStyle = '#666666';
            ctx.fillText(color.hex, x + 60, y + 40);
        }

        return canvas;
    }
}

// Export for use in other modules
window.NumberPlacer = NumberPlacer;
