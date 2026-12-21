import {
    importExistingTrees,
    isAuthorizedAdmin,
    isFirebaseConfigured,
    saveFamilyTree,
    signInWithGoogle,
    signOutAdmin,
    watchAdminAuth,
    watchFamilyTrees
} from "./family-cloud.js";

const status = document.getElementById("admin-status");
const loginPanel = document.getElementById("login-panel");
const editorPanel = document.getElementById("editor-panel");
const familySelect = document.getElementById("family-select");
const memberSelect = document.getElementById("member-select");
const parentSelect = document.getElementById("parent-select");
const nameInput = document.getElementById("member-name");
const descriptionInput = document.getElementById("member-description");

let families = [];
let stopWatchingTrees = null;

function showStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("error", Boolean(isError));
}

function currentFamily() {
    return families[Number(familySelect.value)];
}

function pathValue(path) {
    return JSON.stringify(path);
}

function getAtPath(root, path) {
    return path.reduce((node, index) => node && node.children && node.children[index], root);
}

function getParentAtPath(root, path) {
    if (!path.length) return null;
    return getAtPath(root, path.slice(0, -1));
}

function visitNodes(nodes, callback, path) {
    nodes.forEach((node, index) => {
        const nodePath = [...path, index];
        callback(node, nodePath);
        if (Array.isArray(node.children)) visitNodes(node.children, callback, nodePath);
    });
}

function addTreeOptions(select, family, includeRoot) {
    select.replaceChildren();
    if (includeRoot) {
        const root = document.createElement("option");
        root.value = "[]";
        root.textContent = `${family.name} (kryefamilja)`;
        select.appendChild(root);
    } else {
        const empty = document.createElement("option");
        empty.value = "";
        empty.textContent = "Zgjidh anëtarin";
        select.appendChild(empty);
    }

    visitNodes(family.children || [], (node, path) => {
        const option = document.createElement("option");
        option.value = pathValue(path);
        option.textContent = `${"— ".repeat(path.length)}${node.name}`;
        select.appendChild(option);
    }, []);
}

function renderFamilyOptions() {
    familySelect.replaceChildren();
    families.forEach((family, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = family.name;
        familySelect.appendChild(option);
    });
    renderMemberOptions();
}

function renderMemberOptions() {
    const family = currentFamily();
    if (!family) return;
    addTreeOptions(memberSelect, family, false);
    addTreeOptions(parentSelect, family, true);
    nameInput.value = "";
    descriptionInput.value = "";
}

function collectFormData() {
    const name = nameInput.value.trim();
    if (!name) throw new Error("Shkruaj emrin e anëtarit.");
    return { name, description: descriptionInput.value.trim(), children: [] };
}

async function persistFamily(index) {
    await saveFamilyTree(families[index], index);
    showStatus("Ndryshimet u ruajtën në Firebase.", false);
}

document.getElementById("google-login").addEventListener("click", async () => {
    try {
        await signInWithGoogle();
        showStatus("Hyrja u krye.", false);
    } catch (error) {
        showStatus(`Hyrja dështoi: ${error.message}`, true);
    }
});

document.getElementById("sign-out").addEventListener("click", async () => {
    try {
        await signOutAdmin();
    } catch (error) {
        showStatus(`Dalja dështoi: ${error.message}`, true);
    }
});

document.getElementById("import-tree").addEventListener("click", async () => {
    const button = document.getElementById("import-tree");
    button.disabled = true;
    try {
        const currentData = window.getFamilyTreeData();
        await importExistingTrees(currentData);
        showStatus("Trungu ekzistues u ngarkua në Firebase. Përmbajtja origjinale në script.js mbetet e paprekur.", false);
    } catch (error) {
        showStatus(`Importi dështoi: ${error.message}`, true);
    } finally {
        button.disabled = false;
    }
});

familySelect.addEventListener("change", renderMemberOptions);
memberSelect.addEventListener("change", () => {
    const family = currentFamily();
    if (!family || !memberSelect.value) {
        nameInput.value = "";
        descriptionInput.value = "";
        return;
    }
    const member = getAtPath(family, JSON.parse(memberSelect.value));
    if (!member) return;
    nameInput.value = member.name;
    descriptionInput.value = member.description || "";
});

document.getElementById("add-member").addEventListener("click", async () => {
    const index = Number(familySelect.value);
    const family = currentFamily();
    if (!family) return;
    try {
        const newMember = collectFormData();
        const parent = getAtPath(family, JSON.parse(parentSelect.value));
        if (!parent) throw new Error("Zgjidh degën ku do të shtohet anëtari.");
        const previous = JSON.parse(JSON.stringify(family));
        if (!Array.isArray(parent.children)) parent.children = [];
        parent.children.push(newMember);
        try {
            await persistFamily(index);
        } catch (error) {
            families[index] = previous;
            throw error;
        }
        renderMemberOptions();
    } catch (error) {
        showStatus(`Shtimi dështoi: ${error.message}`, true);
    }
});

document.getElementById("update-member").addEventListener("click", async () => {
    const index = Number(familySelect.value);
    const family = currentFamily();
    if (!family || !memberSelect.value) {
        showStatus("Zgjidh një anëtar për ta ndryshuar.", true);
        return;
    }
    try {
        const path = JSON.parse(memberSelect.value);
        const member = getAtPath(family, path);
        if (!member) throw new Error("Anëtari i zgjedhur nuk u gjet.");
        const updated = collectFormData();
        const previous = JSON.parse(JSON.stringify(family));
        member.name = updated.name;
        member.description = updated.description;
        try {
            await persistFamily(index);
        } catch (error) {
            families[index] = previous;
            throw error;
        }
        renderMemberOptions();
    } catch (error) {
        showStatus(`Ruajtja dështoi: ${error.message}`, true);
    }
});

document.getElementById("delete-member").addEventListener("click", async () => {
    const index = Number(familySelect.value);
    const family = currentFamily();
    if (!family || !memberSelect.value) {
        showStatus("Zgjidh një anëtar për ta fshirë.", true);
        return;
    }
    const path = JSON.parse(memberSelect.value);
    const member = getAtPath(family, path);
    if (!member || !window.confirm(`Të fshihet "${member.name}" dhe të gjithë pasardhësit e tij?`)) return;
    const parent = getParentAtPath(family, path);
    if (!parent || !Array.isArray(parent.children)) {
        showStatus("Anëtari nuk mund të fshihet.", true);
        return;
    }
    const previous = JSON.parse(JSON.stringify(family));
    parent.children.splice(path[path.length - 1], 1);
    try {
        await persistFamily(index);
        renderMemberOptions();
    } catch (error) {
        families[index] = previous;
        showStatus(`Fshirja dështoi: ${error.message}`, true);
    }
});

if (!isFirebaseConfigured()) {
    showStatus("Firebase nuk është konfiguruar ende. Plotëso firebase-config.js sipas hapave të Firebase Console.", true);
} else {
    loginPanel.hidden = false;
    showStatus("Firebase është gati. Hyr me emailin e administratorit.", false);
    try {
        watchAdminAuth(user => {
            const isAdmin = isAuthorizedAdmin(user);
            loginPanel.hidden = isAdmin;
            editorPanel.hidden = !isAdmin;
            if (stopWatchingTrees) {
                stopWatchingTrees();
                stopWatchingTrees = null;
            }
            if (isAdmin) {
                showStatus(`U kyçe si ${user.email || "administrator"}.`, false);
                stopWatchingTrees = watchFamilyTrees(data => {
                    families = data;
                    if (families.length) {
                        document.getElementById("import-tree").hidden = true;
                        renderFamilyOptions();
                        showStatus("Të dhënat e trungut u ngarkuan nga Firebase.", false);
                    } else {
                        document.getElementById("import-tree").hidden = false;
                        families = window.getFamilyTreeData();
                        renderFamilyOptions();
                        showStatus("Firebase është bosh. Përdor butonin e importit për të ruajtur trungun ekzistues.", false);
                    }
                }, error => showStatus(`Nuk u lexuan të dhënat: ${error.message}`, true));
            } else if (user) {
                showStatus("Kjo llogari nuk është administratore. Hyr me jeton.elezi01@gmail.com.", true);
            } else {
                showStatus("Hyr me emailin e administratorit.", false);
            }
        });
    } catch (error) {
        showStatus(`Firebase nuk u inicializua: ${error.message}`, true);
    }
}
