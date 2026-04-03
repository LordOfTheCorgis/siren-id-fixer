const fs = require('fs');
const path = require('path');

const RESERVED_IDS = 30; // Reserve the first 30 IDs for base game compatibility
const MAX_ID = 255; // GTA V hardcoded siren ID limit

/**
 * Gets the next available free siren ID that isn't currently used.
 */
function getNextFreeId(usedIds) {
    for (let i = RESERVED_IDS + 1; i <= MAX_ID; i++) {
        if (!usedIds.has(i)) {
            return i;
        }
    }
    return null; // Return null if we hit the limit of 255
}

/**
 * Recursively find all .meta and .xml files in a directory.
 */
function getAllFiles(dirPath, arrayOfFiles) {
    let files;
    try {
        files = fs.readdirSync(dirPath);
    } catch (e) {
        return arrayOfFiles;
    }

    arrayOfFiles = arrayOfFiles || [];

    files.forEach(function(file) {
        let fullPath = path.join(dirPath, file);
        try {
            if (fs.statSync(fullPath).isDirectory()) {
                // Skip the hidden folders and large stream folders to greatly speed up parsing
                if (!file.startsWith('.') && file !== 'stream') {
                    arrayOfFiles = getAllFiles(fullPath, arrayOfFiles);
                }
            } else {
                if (file.endsWith('.meta') || file.endsWith('.xml')) {
                    arrayOfFiles.push(fullPath);
                }
            }
        } catch (e) {
            // Unreadable/missing file error wrapper
        }
    });

    return arrayOfFiles;
}

function runFixer() {
    console.log('^3[SirenIdFixer]^0 Starting automatic scan of all server resources...');
    let numResources = GetNumResources();
    let resources = [];
    for (let i = 0; i < numResources; i++) {
        resources.push(GetResourceByFindIndex(i));
    }

    let allMetaFiles = {};
    let usedIds = new Set();
    
    // Pre-fill reserved IDs so we never overwrite vanilla IDs
    for (let i = 0; i <= RESERVED_IDS; i++) {
        usedIds.add(i);
    }

    let modifications = {}; // Keeps track of how we switch them -> { resName: { oldId: newId } }
    let idDefinitionsByResource = {};

    // Pass 1: Global discovery. First, log all siren settings defined on the server that do not conflict
    // and store their IDs so we don't accidentally reuse an ID someone already explicitly set.
    resources.forEach(resName => {
        let resPath = GetResourcePath(resName);
        if (!resPath) return;

        let files = getAllFiles(resPath, []);
        allMetaFiles[resName] = files;

        files.forEach(file => {
            let content;
            try {
                content = fs.readFileSync(file, 'utf8');
            } catch (e) {
                return;
            }

            // Look specifically for CVarSirenSetting and CVarTenSirenSetting blocks
            let blockRegex = /<Item\s+type="(?:CVarSirenSetting|CVarTenSirenSetting)">([\s\S]*?)<\/Item>/gi;
            let match;
            while ((match = blockRegex.exec(content)) !== null) {
                let block = match[0];
                let idRegex = /<id\s+value\s*=\s*["'](\d+)["']/i;
                let idMatch = idRegex.exec(block);
                if (idMatch) {
                    let id = parseInt(idMatch[1]);
                    if (!idDefinitionsByResource[resName]) idDefinitionsByResource[resName] = {};
                    idDefinitionsByResource[resName][id] = true;
                }
            }
        });
    });

    // Pass 1.5: Determine conflicts. If an ID has been claimed, we assign a clean, free ID to the latter resource.
    resources.forEach(resName => {
        if (!idDefinitionsByResource[resName]) return;
        
        let resourceReplacements = {};
        let definedIds = Object.keys(idDefinitionsByResource[resName]).map(Number);
        
        definedIds.forEach(id => {
            if (usedIds.has(id)) {
                let newId = getNextFreeId(usedIds);
                if (newId !== null) {
                    resourceReplacements[id] = newId;
                    usedIds.add(newId);
                    console.log(`^3[SirenIdFixer]^0 [^2${resName}^0] Conflict on ID ^1${id}^0. Reassigned to ^2${newId}^0.`);
                } else {
                    console.log(`^3[SirenIdFixer]^0 [^1${resName}^0] ^1WARNING: Siren limit reached (255)! Cannot resolve overlap for ID ${id}.^0`);
                }
            } else {
                usedIds.add(id);
            }
        });

        if (Object.keys(resourceReplacements).length > 0) {
            modifications[resName] = resourceReplacements;
        }
    });

    // Pass 2: Re-write the XML / .meta files cleanly using only our mapping dictionary.
    let filesModifiedCount = 0;
    
    for (let resName in modifications) {
        let replacements = modifications[resName];
        let files = allMetaFiles[resName];

        files.forEach(file => {
            let content;
            try {
                content = fs.readFileSync(file, 'utf8');
            } catch (e) {
                return;
            }

            let modified = false;

            // 2A. Update the master definition ID inside carcols.meta
            let blockRegex = /<Item\s+type="(?:CVarSirenSetting|CVarTenSirenSetting)">([\s\S]*?)<\/Item>/gi;
            content = content.replace(blockRegex, (match) => {
                let replaceIdRegex = /(<id\s+value\s*=\s*["'])(\d+)(["'])/i;
                return match.replace(replaceIdRegex, (idMatch, prefix, idStr, suffix) => {
                    let id = parseInt(idStr);
                    if (replacements[id]) {
                        modified = true;
                        return `${prefix}${replacements[id]}${suffix}`;
                    }
                    return idMatch;
                });
            });

            // 2B. Update references to this ID in carvariations.meta so the vehicle actually uses the new ID
            for (let oldIdStr in replacements) {
                let oldId = parseInt(oldIdStr);
                let newId = replacements[oldId];
                let refRegex = new RegExp(`(<sirenSettings\\s+value\\s*=\\s*["'])(${oldId})(["'])`, 'gi');
                if (refRegex.test(content)) {
                    modified = true;
                    content = content.replace(refRegex, `$1${newId}$3`);
                }
            }

            if (modified) {
                try {
                    fs.writeFileSync(file, content, 'utf8');
                    filesModifiedCount++;
                    console.log(`^3[SirenIdFixer]^0 Updated overlapping IDs inside ^5${path.basename(file)}^0 (^2${resName}^0)`);
                } catch (e) {
                    console.log(`^3[SirenIdFixer]^0 ^1Failed to commit file write for ${file}^0`);
                }
            }
        });
    }

    let modifiedResCount = Object.keys(modifications).length;
    if (modifiedResCount > 0) {
        console.log(`^3[SirenIdFixer]^0 Scan complete. Reassigned ^2${modifiedResCount}^0 overlapping resource groups across ^2${filesModifiedCount}^0 files.`);
    } else {
        console.log(`^3[SirenIdFixer]^0 Scan complete. Everything is organized! No siren setting overlaps were found.`);
    }
}

// Automatically fires when the script resource first starts on the server.
runFixer();

// Allows server admins to run the fixer manually at any time if they hotswap car resources.
RegisterCommand('fixsirens', (source, args, rawCommand) => {
    if (source === 0) { 
        runFixer();
    } else {
        console.log("This command can only be run securely from the F8 Server Console.");
    }
}, true);
