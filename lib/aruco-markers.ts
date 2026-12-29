// ArUco ARUCO_6X6_1000 dictionary
// Format: Each marker is encoded as an array of bytes
// The bytes represent a 6x6 bit pattern (36 bits total = 5 bytes)
// This matches the OpenCV ArUco dictionary format exactly
// Source: https://github.com/opencv/opencv_contrib/blob/4.x/modules/aruco/src/predefined_dictionaries.hpp

// Extended dictionary to support more models (0-99 for up to 25 models)
// Each model uses 4 consecutive marker IDs
// Values from official OpenCV ARUCO_6X6_1000 / DICT_6X6_1000 dictionary
const ARUCO_6X6_1000_DICT: { [key: number]: number[] } = {
  0: [30, 61, 216, 42, 6],
  1: [14, 251, 163, 137, 1],
  2: [21, 144, 126, 172, 13],
  3: [201, 27, 48, 105, 14],
  4: [214, 7, 214, 225, 5],
  5: [216, 232, 224, 230, 8],
  6: [66, 104, 180, 31, 5],
  7: [136, 165, 15, 41, 10],
  8: [48, 125, 82, 79, 13],
  9: [60, 47, 52, 179, 12],
  10: [69, 223, 199, 78, 3],
  11: [72, 216, 91, 37, 7],
  12: [113, 5, 88, 252, 6],
  13: [134, 220, 250, 208, 7],
  14: [141, 114, 169, 63, 6],
  15: [162, 184, 157, 205, 14],
  16: [9, 253, 30, 156, 4],
  17: [21, 77, 189, 24, 15],
  18: [48, 10, 49, 14, 2],
  19: [72, 7, 239, 175, 13],
  20: [86, 223, 17, 219, 6],
  21: [102, 136, 50, 116, 12],
  22: [118, 232, 203, 120, 1],
  23: [154, 83, 217, 207, 3],
  // Markers 24+ from official OpenCV DICT_6X6_1000
  24: [169, 203, 132, 2, 4],
  25: [198, 117, 73, 73, 0],
  26: [193, 210, 136, 148, 1],
  27: [231, 72, 8, 82, 11],
  28: [234, 47, 202, 132, 8],
  29: [233, 99, 183, 123, 1],
  30: [250, 54, 101, 42, 15],
  31: [6, 91, 255, 123, 13],
  32: [5, 65, 215, 45, 6],
  33: [12, 247, 36, 106, 2],
  34: [19, 56, 163, 158, 11],
  35: [21, 168, 147, 231, 4],
  36: [58, 65, 126, 233, 14],
  37: [79, 17, 226, 108, 0],
  38: [83, 13, 182, 210, 0],
  39: [88, 155, 250, 227, 4],
  40: [100, 9, 232, 160, 11],
  41: [96, 83, 122, 137, 1],
  42: [97, 89, 6, 155, 10],
  43: [107, 255, 120, 215, 11],
  44: [112, 173, 150, 164, 15],
  45: [117, 132, 111, 113, 10],
  46: [122, 149, 25, 47, 12],
  47: [134, 9, 118, 10, 10],
  48: [138, 45, 68, 195, 15],
  49: [147, 235, 120, 177, 4],
  50: [152, 141, 168, 77, 4],
  51: [158, 222, 43, 60, 8],
  52: [165, 41, 224, 123, 8],
  53: [181, 147, 184, 85, 15],
  54: [183, 248, 228, 38, 15],
  55: [188, 32, 82, 37, 14],
  56: [192, 68, 135, 118, 5],
  57: [196, 195, 36, 37, 9],
  58: [197, 169, 27, 216, 13],
  59: [206, 115, 230, 178, 12],
  60: [205, 12, 166, 39, 2],
  61: [201, 67, 93, 68, 13],
  62: [207, 190, 128, 243, 4],
  63: [229, 125, 21, 135, 7],
  64: [239, 198, 133, 142, 9],
  65: [247, 126, 243, 119, 2],
  66: [44, 228, 63, 37, 4],
  67: [43, 220, 255, 75, 3],
  68: [55, 199, 221, 189, 10],
  69: [161, 162, 84, 224, 15],
  70: [169, 130, 193, 187, 5],
  71: [216, 27, 73, 176, 8],
  72: [3, 88, 41, 248, 6],
  73: [7, 196, 9, 95, 12],
  74: [15, 226, 102, 23, 11],
  75: [20, 72, 54, 68, 1],
  76: [16, 173, 95, 251, 7],
  77: [18, 130, 149, 83, 15],
  78: [22, 225, 49, 132, 12],
  79: [24, 122, 73, 107, 0],
  80: [26, 232, 134, 17, 2],
  81: [25, 19, 174, 10, 1],
  82: [27, 103, 181, 161, 7],
  83: [37, 220, 149, 240, 11],
  84: [40, 137, 97, 247, 6],
  85: [51, 84, 20, 106, 10],
  86: [49, 193, 108, 31, 7],
  87: [51, 203, 24, 198, 6],
  88: [62, 207, 228, 144, 15],
  89: [70, 69, 24, 163, 15],
  90: [68, 186, 112, 182, 7],
  91: [65, 156, 98, 62, 8],
  92: [72, 209, 145, 74, 1],
  93: [84, 244, 153, 246, 13],
  94: [87, 90, 156, 129, 3],
  95: [85, 131, 85, 178, 12],
  96: [87, 183, 118, 16, 15],
  97: [92, 52, 54, 254, 4],
  98: [92, 72, 252, 119, 14],
  99: [94, 110, 239, 64, 2]
};

export const ARUCO_MARKER_COUNT = Object.keys(ARUCO_6X6_1000_DICT).length;

/**
 * Generate SVG for an ArUco marker from ARUCO_6X6_1000 dictionary
 * Uses the same algorithm as the JavaScript marker generator
 * @param size - Width and height to give the SVG; without it, it fills its container
 */
export function generateArucoMarkerSVG(markerId: number, size?: number): string {
  const dimensions = size ? ` width="${size}" height="${size}"` : '';
  const bytes = ARUCO_6X6_1000_DICT[markerId];
  
  if (!bytes) {
    console.warn(`ArUco marker ID ${markerId} not in dictionary`);
    // Return a simple error marker
    return '<svg' + dimensions + ' viewBox="0 0 8 8" xmlns="http://www.w3.org/2000/svg"><rect width="8" height="8" fill="black"/></svg>';
  }
  
  const width = 6;
  const height = 6;
  const bits: number[] = [];
  const bitsCount = width * height;
  
  // Parse marker's bytes into bits (same algorithm as the JS generator)
  for (const byte of bytes) {
    const start = bitsCount - bits.length;
    for (let i = Math.min(7, start - 1); i >= 0; i--) {
      bits.push((byte >> i) & 1);
    }
  }
  
  // Generate SVG with border
  let svg = '<svg' + dimensions + ' viewBox="0 0 ' + (width + 2) + ' ' + (height + 2) + '" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">';
  
  // Background rect (black border)
  svg += '<rect x="0" y="0" width="' + (width + 2) + '" height="' + (height + 2) + '" fill="black"/>';
  
  // Draw white pixels with PDF artifact fixes
  for (let i = 0; i < height; i++) {
    for (let j = 0; j < width; j++) {
      const white = bits[i * height + j];
      if (!white) continue;
      
      let pixelWidth = 1;
      let pixelHeight = 1;
      
      // Fix PDF rendering artifacts by extending adjacent white pixels
      if ((j < width - 1) && (bits[i * height + j + 1])) {
        pixelWidth = 1.5;
      }
      
      svg += '<rect width="' + pixelWidth + '" height="' + pixelHeight + '" x="' + (j + 1) + '" y="' + (i + 1) + '" fill="white"/>';
      
      // Add vertical extension for adjacent white pixels
      if ((i < height - 1) && (bits[(i + 1) * height + j])) {
        svg += '<rect width="1" height="1.5" x="' + (j + 1) + '" y="' + (i + 1) + '" fill="white"/>';
      }
    }
  }
  
  svg += '</svg>';
  return svg;
}

