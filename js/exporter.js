/**
 * Exporter - Exports paint by numbers results to PDF and PNG formats
 */

class Exporter {
    constructor() {
        this.formats = {
            'A4': { width: 210, height: 297 },
            'A3': { width: 297, height: 420 },
            'Letter': { width: 216, height: 279 },
            'Custom': { width: 210, height: 297 }
        };
        this.dpi = 96;
        this.mmToPixels = this.dpi / 25.4;
    }

    /**
     * Export to PDF document
     * @param {Object} options - Export options
     * @returns {Promise<Blob>}
     */
    async exportToPDF(options) {
        const {
            bwCanvas,
            coloredCanvas,
            paletteCanvas,
            format = 'A4',
            title = 'Paint by Numbers'
        } = options;

        // Get jsPDF from global scope
        const { jsPDF } = window.jspdf;
        
        // Create PDF with specified format
        const pageFormat = this.formats[format] || this.formats['A4'];
        const isLandscape = bwCanvas.width > bwCanvas.height;
        
        const pdf = new jsPDF({
            orientation: isLandscape ? 'landscape' : 'portrait',
            unit: 'mm',
            format: [pageFormat.width, pageFormat.height]
        });

        const pageWidth = isLandscape ? pageFormat.height : pageFormat.width;
        const pageHeight = isLandscape ? pageFormat.width : pageFormat.height;
        const margin = 10;
        const contentWidth = pageWidth - margin * 2;
        const contentHeight = pageHeight - margin * 2 - 20; // Space for title

        // Page 1: Black & White outline with numbers
        this.addTitle(pdf, 'Розмальовка по номерах (чорно-біла)', pageWidth);
        this.addCanvasToPage(pdf, bwCanvas, margin, 25, contentWidth, contentHeight);
        this.addPageNumber(pdf, 1, pageWidth, pageHeight);

        // Page 2: Colored reference
        if (coloredCanvas) {
            pdf.addPage();
            this.addTitle(pdf, 'Кольоровий референс', pageWidth);
            this.addCanvasToPage(pdf, coloredCanvas, margin, 25, contentWidth, contentHeight);
            this.addPageNumber(pdf, 2, pageWidth, pageHeight);
        }

        // Page 3: Color palette
        if (paletteCanvas) {
            pdf.addPage();
            this.addTitle(pdf, 'Палітра кольорів', pageWidth);
            this.addCanvasToPage(pdf, paletteCanvas, margin, 25, contentWidth, contentHeight - 20);
            this.addPageNumber(pdf, 3, pageWidth, pageHeight);
        }

        return pdf.output('blob');
    }

    /**
     * Add title to PDF page
     */
    addTitle(pdf, title, pageWidth) {
        pdf.setFontSize(16);
        pdf.setFont('helvetica', 'bold');
        pdf.text(title, pageWidth / 2, 15, { align: 'center' });
    }

    /**
     * Add canvas to PDF page with proper scaling
     */
    addCanvasToPage(pdf, canvas, x, y, maxWidth, maxHeight) {
        const imgData = canvas.toDataURL('image/png');
        
        // Calculate dimensions maintaining aspect ratio
        const canvasRatio = canvas.width / canvas.height;
        const maxRatio = maxWidth / maxHeight;
        
        let width, height;
        
        if (canvasRatio > maxRatio) {
            // Canvas is wider - fit to width
            width = maxWidth;
            height = maxWidth / canvasRatio;
        } else {
            // Canvas is taller - fit to height
            height = maxHeight;
            width = maxHeight * canvasRatio;
        }

        // Center the image
        const offsetX = x + (maxWidth - width) / 2;
        const offsetY = y + (maxHeight - height) / 2;

        pdf.addImage(imgData, 'PNG', offsetX, offsetY, width, height);
    }

    /**
     * Add page number to PDF
     */
    addPageNumber(pdf, pageNum, pageWidth, pageHeight) {
        pdf.setFontSize(10);
        pdf.setFont('helvetica', 'normal');
        pdf.text(`Сторінка ${pageNum}`, pageWidth / 2, pageHeight - 5, { align: 'center' });
    }

    /**
     * Export canvas to PNG
     * @param {HTMLCanvasElement} canvas - Canvas to export
     * @param {string} filename - Filename for download
     */
    exportToPNG(canvas, filename = 'paint-by-numbers.png') {
        return new Promise((resolve) => {
            canvas.toBlob((blob) => {
                resolve(blob);
            }, 'image/png', 1);
        });
    }

    /**
     * Export canvas to SVG (for vector output)
     * @param {Object} options - SVG export options
     * @returns {string} - SVG string
     */
    exportToSVG(options) {
        const {
            width,
            height,
            regions,
            boundaryMap,
            palette,
            showNumbers = true
        } = options;

        let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="white"/>
  <g id="regions">`;

        // Draw region boundaries as paths
        const paths = this.generateBoundaryPaths(boundaryMap, width, height);
        
        for (const pathData of paths) {
            svg += `\n    <path d="${pathData}" fill="none" stroke="black" stroke-width="1"/>`;
        }

        svg += '\n  </g>';

        // Add numbers if needed
        if (showNumbers) {
            svg += '\n  <g id="numbers" font-family="Arial, sans-serif" font-size="10" font-weight="bold" text-anchor="middle">';
            
            for (const region of regions) {
                const number = palette[region.colorIndex]?.number || region.colorIndex + 1;
                svg += `\n    <text x="${region.centroid.x}" y="${region.centroid.y + 4}">${number}</text>`;
            }
            
            svg += '\n  </g>';
        }

        svg += '\n</svg>';

        return svg;
    }

    /**
     * Generate SVG path data from boundary map
     */
    generateBoundaryPaths(boundaryMap, width, height) {
        const paths = [];
        let currentPath = '';
        
        for (let y = 0; y < height; y++) {
            let inBoundary = false;
            let startX = 0;
            
            for (let x = 0; x < width; x++) {
                const idx = y * width + x;
                const isBoundary = boundaryMap[idx] === 1;
                
                if (isBoundary && !inBoundary) {
                    startX = x;
                    inBoundary = true;
                } else if (!isBoundary && inBoundary) {
                    currentPath += `M${startX},${y}H${x}`;
                    inBoundary = false;
                }
            }
            
            if (inBoundary) {
                currentPath += `M${startX},${y}H${width}`;
            }
        }

        if (currentPath) {
            paths.push(currentPath);
        }

        return paths;
    }

    /**
     * Download blob as file
     * @param {Blob} blob - The blob to download
     * @param {string} filename - The filename
     */
    downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    /**
     * Print canvas
     * @param {HTMLCanvasElement} canvas - Canvas to print
     */
    print(canvas) {
        const printWindow = window.open('', '_blank');
        
        if (!printWindow) {
            throw new Error('Не вдалося відкрити вікно друку. Перевірте налаштування блокувальника popup.');
        }

        const imgData = canvas.toDataURL('image/png');
        
        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Paint by Numbers - Друк</title>
                <style>
                    body {
                        margin: 0;
                        padding: 20px;
                        display: flex;
                        justify-content: center;
                        align-items: flex-start;
                    }
                    img {
                        max-width: 100%;
                        height: auto;
                    }
                    @media print {
                        body {
                            padding: 0;
                        }
                        img {
                            max-height: 100vh;
                            page-break-inside: avoid;
                        }
                    }
                </style>
            </head>
            <body>
                <img src="${imgData}" onload="window.print(); window.close();">
            </body>
            </html>
        `);
        
        printWindow.document.close();
    }

    /**
     * Create high-resolution canvas for printing
     * @param {HTMLCanvasElement} sourceCanvas - Source canvas
     * @param {number} scale - Scale factor
     * @returns {HTMLCanvasElement}
     */
    createHighResCanvas(sourceCanvas, scale = 2) {
        const highResCanvas = document.createElement('canvas');
        highResCanvas.width = sourceCanvas.width * scale;
        highResCanvas.height = sourceCanvas.height * scale;
        
        const ctx = highResCanvas.getContext('2d');
        ctx.scale(scale, scale);
        ctx.drawImage(sourceCanvas, 0, 0);
        
        return highResCanvas;
    }

    /**
     * Create printable PDF with multiple pages for large images
     * @param {Object} options - Export options
     * @returns {Promise<Blob>}
     */
    async createMultiPagePDF(options) {
        const {
            bwCanvas,
            coloredCanvas,
            paletteCanvas,
            format = 'A4',
            tilesX = 1,
            tilesY = 1
        } = options;

        const { jsPDF } = window.jspdf;
        const pageFormat = this.formats[format] || this.formats['A4'];
        
        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'mm',
            format: [pageFormat.width, pageFormat.height]
        });

        const margin = 10;
        const contentWidth = pageFormat.width - margin * 2;
        const contentHeight = pageFormat.height - margin * 2;

        if (tilesX === 1 && tilesY === 1) {
            // Single page
            this.addCanvasToPage(pdf, bwCanvas, margin, margin, contentWidth, contentHeight);
        } else {
            // Multi-page tiled output
            const tileWidth = bwCanvas.width / tilesX;
            const tileHeight = bwCanvas.height / tilesY;
            
            let isFirstPage = true;

            for (let ty = 0; ty < tilesY; ty++) {
                for (let tx = 0; tx < tilesX; tx++) {
                    if (!isFirstPage) {
                        pdf.addPage();
                    }
                    isFirstPage = false;

                    // Create tile canvas
                    const tileCanvas = document.createElement('canvas');
                    tileCanvas.width = tileWidth;
                    tileCanvas.height = tileHeight;
                    const tileCtx = tileCanvas.getContext('2d');

                    tileCtx.drawImage(
                        bwCanvas,
                        tx * tileWidth, ty * tileHeight,
                        tileWidth, tileHeight,
                        0, 0,
                        tileWidth, tileHeight
                    );

                    // Add tile info
                    pdf.setFontSize(10);
                    pdf.text(`Частина ${ty * tilesX + tx + 1} з ${tilesX * tilesY}`, pageFormat.width / 2, 8, { align: 'center' });
                    
                    this.addCanvasToPage(pdf, tileCanvas, margin, 12, contentWidth, contentHeight - 5);
                }
            }
        }

        return pdf.output('blob');
    }
}

// Export for use in other modules
window.Exporter = Exporter;
