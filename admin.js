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
const memberSearch = document.getElementById("member-search");
const memberSearchResults = document.getElementById("member-search-results");
const breadcrumb = document.getElementById("admin-breadcrumb");
const currentName = document.getElementById("current-person-name");
const currentDescription = document.getElementById("current-person-description");
const childrenGrid = document.getElementById("admin-children");
const personModal = document.getElementById("person-modal");
const personForm = document.getElementById("person-form");
const personModalTitle = document.getElementById("person-modal-title");
const personName = document.getElementById("person-name");
const personDescription = document.getElementById("person-description");

let families = [];
let selectedPath = [];
let editorMode = "add";
let editorPath = [];
let stopWatchingTrees = null;

function showStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("error", Boolean(isError));
}

function currentFamily() {
    const index = Number(familySelect.value);
    return Number.isInteger(index) ? families[index] : undefined;
}

function getAtPath(root, path) {
    return path.reduce((node, index) => node && node.children && node.children[index], root);
}

function visitNodes(nodes, callback, path) {
    nodes.forEach((node, index) => {
        const nodePath = [...path, index];
        callback(node, nodePath);
        if (Array.isArray(node.children)) visitNodes(node.children, callback, nodePath);
    });
}

function renderBreadcrumb(family) {
    breadcrumb.replaceChildren();
    let node = family;
    let path = [];

    for (let depth = 0; depth <= selectedPath.length; depth++) {
        if (depth > 0) {
            const childIndex = selectedPath[depth - 1];
            node = node.children && node.children[childIndex];
            if (!node) break;
            path = selectedPath.slice(0, depth);
        }

        const item = document.createElement("li");
        if (depth === selectedPath.length) {
            const active = document.createElement("span");
            active.className = "current";
            active.textContent = node.name;
            item.appendChild(active);
        } else {
            const link = document.createElement("button");
            const targetPath = path.slice();
            link.type = "button";
            link.textContent = `${node.name} >`;
            link.addEventListener("click", () => {
                selectedPath = targetPath;
                renderTree();
            });
            item.appendChild(link);
        }
        breadcrumb.appendChild(item);
    }
}

function renderTree() {
    const family = currentFamily();
    childrenGrid.replaceChildren();

    if (!family) {
        currentName.textContent = "";
        currentDescription.textContent = "";
        breadcrumb.replaceChildren();
        return;
    }

    let person = family;
    for (const index of selectedPath) {
        person = person.children && person.children[index];
        if (!person) {
            selectedPath = [];
            person = family;
            break;
        }
    }

    currentName.textContent = person.name;
    currentDescription.textContent = person.description || "";
    document.getElementById("tree-back").disabled = selectedPath.length === 0;
    document.getElementById("delete-current").hidden = selectedPath.length === 0;
    renderBreadcrumb(family);

    const children = Array.isArray(person.children) ? person.children : [];
    if (!children.length) {
        const empty = document.createElement("p");
        empty.textContent = "Nuk ka anëtarë nën këtë degë.";
        childrenGrid.appendChild(empty);
        return;
    }

    children.forEach((child, index) => {
        const childPath = selectedPath.concat(index);
        const card = document.createElement("article");
        const open = document.createElement("button");
        const description = document.createElement("p");
        const actions = document.createElement("div");
        const edit = document.createElement("button");
        const add = document.createElement("button");
        const remove = document.createElement("button");

        card.className = "admin-person-card";
        open.type = "button";
        open.className = "admin-person-open";
        open.textContent = child.name;
        open.addEventListener("click", () => {
            selectedPath = childPath;
            renderTree();
        });

        description.className = "admin-person-description";
        description.textContent = child.description || "";
        if (!description.textContent) description.hidden = true;

        actions.className = "admin-node-actions";
        edit.type = "button";
        edit.className = "secondary";
        edit.textContent = "✎ Ndrysho";
        edit.addEventListener("click", () => openPersonEditor("edit", childPath));

        add.type = "button";
        add.textContent = "+ Nën këtë emër";
        add.addEventListener("click", () => openPersonEditor("add", childPath));

        remove.type = "button";
        remove.className = "danger";
        remove.textContent = "Fshi";
        remove.addEventListener("click", () => deletePerson(childPath));

        actions.append(edit, add, remove);
        card.append(open, description, actions);
        childrenGrid.appendChild(card);
    });
}

function renderFamilyOptions() {
    const selectedName = currentFamily() && currentFamily().name;
    familySelect.replaceChildren();
    families.forEach((family, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = family.name;
        familySelect.appendChild(option);
    });

    const selectedIndex = families.findIndex(family => family.name === selectedName);
    familySelect.value = String(selectedIndex >= 0 ? selectedIndex : 0);
    renderTree();
    searchMembers();
}

function mergeFamilyTrees(cloudFamilies) {
    if (typeof window.getFamilyTreeData !== "function") return cloudFamilies;

    const originalFamilies = window.getFamilyTreeData();
    const cloudByName = new Map(cloudFamilies.map(family => [family.name, family]));
    const merged = originalFamilies.map(family => cloudByName.get(family.name) || family);
    const originalNames = new Set(originalFamilies.map(family => family.name));
    cloudFamilies.forEach(family => {
        if (!originalNames.has(family.name)) merged.push(family);
    });
    return merged;
}

function searchMembers() {
    const query = memberSearch.value.trim().toLocaleLowerCase();
    memberSearchResults.replaceChildren();
    if (query.length < 2) {
        memberSearchResults.hidden = true;
        return;
    }

    const matches = [];
    families.forEach((family, familyIndex) => {
        visitNodes(family.children || [], (member, path) => {
            if (!member.name.toLocaleLowerCase().includes(query)) return;
            const ancestors = [family.name];
            let current = family;
            path.forEach(index => {
                current = current.children[index];
                ancestors.push(current.name);
            });
            const parent = getAtPath(family, path.slice(0, -1));
            matches.push({
                familyIndex,
                familyName: family.name,
                path,
                member,
                fatherName: parent.name,
                ancestors
            });
        }, []);
    });

    memberSearchResults.hidden = false;
    if (!matches.length) {
        const empty = document.createElement("p");
        empty.textContent = "Nuk u gjet asnjë anëtar me këtë emër.";
        memberSearchResults.appendChild(empty);
        return;
    }

    matches.slice(0, 50).forEach(match => {
        const button = document.createElement("button");
        const name = document.createElement("strong");
        const father = document.createElement("span");
        const lineage = document.createElement("small");

        button.type = "button";
        button.className = "admin-search-result";
        button.setAttribute("role", "option");
        name.textContent = match.member.name;
        father.textContent = `Babai: ${match.fatherName} · Familja: ${match.familyName}`;
        lineage.textContent = match.ancestors.join(" > ");
        button.append(name, father, lineage);
        button.addEventListener("click", () => {
            familySelect.value = String(match.familyIndex);
            selectedPath = match.path.slice();
            memberSearchResults.hidden = true;
            renderTree();
        });
        memberSearchResults.appendChild(button);
    });

    if (matches.length > 50) {
        const more = document.createElement("p");
        more.textContent = `U gjetën ${matches.length} rezultate; shfaqen 50 të parat. Shkruaj më shumë shkronja për ta ngushtuar kërkimin.`;
        memberSearchResults.appendChild(more);
    }
}

function openPersonEditor(mode, path) {
    const family = currentFamily();
    if (!family) return;

    editorMode = mode;
    editorPath = path.slice();
    const node = mode === "edit" ? getAtPath(family, editorPath) : null;
    if (mode === "edit" && !node) {
        showStatus("Anëtari nuk u gjet.", true);
        return;
    }

    if (mode === "add") {
        selectedPath = path.slice();
        renderTree();
        personModalTitle.textContent = `Shto anëtar nën ${getAtPath(family, path).name}`;
        personName.value = "";
        personDescription.value = "";
        personName.disabled = false;
    } else {
        personModalTitle.textContent = editorPath.length ? "Modifiko anëtarin" : "Modifiko përshkrimin e familjes";
        personName.value = node.name;
        personDescription.value = node.description || "";
        personName.disabled = editorPath.length === 0;
    }

    personModal.hidden = false;
    if (!personName.disabled) personName.focus();
    else personDescription.focus();
}

function closePersonEditor() {
    personModal.hidden = true;
    personName.disabled = false;
}

async function savePerson(event) {
    event.preventDefault();
    const index = Number(familySelect.value);
    const family = currentFamily();
    if (!family) return;

    const name = personName.value.trim();
    if (!name) {
        showStatus("Shkruaj emrin e anëtarit.", true);
        return;
    }

    const previous = JSON.parse(JSON.stringify(family));
    try {
        if (editorMode === "add") {
            const parent = getAtPath(family, editorPath);
            if (!parent) throw new Error("Dega ku po shton anëtarin nuk u gjet.");
            if (!Array.isArray(parent.children)) parent.children = [];
            parent.children.push({
                name,
                description: personDescription.value.trim(),
                children: []
            });
        } else {
            const node = getAtPath(family, editorPath);
            if (!node) throw new Error("Anëtari që po ndryshon nuk u gjet.");
            if (editorPath.length) node.name = name;
            node.description = personDescription.value.trim();
        }

        await saveFamilyTree(family, index);
        closePersonEditor();
        renderTree();
        searchMembers();
        showStatus(editorMode === "add" ? "Anëtari u shtua në Firebase." : "Ndryshimet u ruajtën në Firebase.", false);
    } catch (error) {
        families[index] = previous;
        renderTree();
        showStatus(`Ruajtja dështoi: ${error.message}`, true);
    }
}

async function deletePerson(path) {
    const index = Number(familySelect.value);
    const family = currentFamily();
    if (!family || !path.length) return;

    const person = getAtPath(family, path);
    if (!person || !window.confirm(`Të fshihet "${person.name}" dhe të gjithë pasardhësit e tij?`)) return;
    const parent = getAtPath(family, path.slice(0, -1));
    if (!parent || !Array.isArray(parent.children)) {
        showStatus("Anëtari nuk mund të fshihet.", true);
        return;
    }

    const previous = JSON.parse(JSON.stringify(family));
    parent.children.splice(path[path.length - 1], 1);
    try {
        await saveFamilyTree(family, index);
        if (selectedPath.length >= path.length && path.every((value, i) => selectedPath[i] === value)) {
            selectedPath = path.slice(0, -1);
        }
        renderTree();
        searchMembers();
        showStatus("Anëtari u fshi nga Firebase.", false);
    } catch (error) {
        families[index] = previous;
        renderTree();
        showStatus(`Fshirja dështoi: ${error.message}`, true);
    }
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

document.getElementById("import-tree").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
        if (typeof window.getFamilyTreeData !== "function") {
            throw new Error("Përditëso script.js në faqen e publikuar dhe rifreskoje.");
        }
        const result = await importExistingTrees(window.getFamilyTreeData());
        showStatus(
            result.added
                ? `U shtuan ${result.added} familje që mungonin; të dhënat ekzistuese nuk u mbishkruan.`
                : "Të gjitha familjet janë tashmë në Firebase.",
            false
        );
    } catch (error) {
        showStatus(`Importi dështoi: ${error.message}`, true);
    } finally {
        button.disabled = false;
    }
});

familySelect.addEventListener("change", () => {
    selectedPath = [];
    renderTree();
});
memberSearch.addEventListener("input", searchMembers);
document.getElementById("tree-back").addEventListener("click", () => {
    if (!selectedPath.length) return;
    selectedPath = selectedPath.slice(0, -1);
    renderTree();
});
document.getElementById("edit-current").addEventListener("click", () => openPersonEditor("edit", selectedPath));
document.getElementById("add-current").addEventListener("click", () => openPersonEditor("add", selectedPath));
document.getElementById("delete-current").addEventListener("click", () => deletePerson(selectedPath));
document.getElementById("cancel-edit").addEventListener("click", closePersonEditor);
personForm.addEventListener("submit", savePerson);
personModal.addEventListener("click", event => {
    if (event.target === personModal) closePersonEditor();
});

if (!isFirebaseConfigured()) {
    showStatus("Firebase nuk është konfiguruar ende. Kontrollo firebase-config.js.", true);
} else {
    loginPanel.hidden = false;
    showStatus("Firebase është gati. Hyr me Google.", false);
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
                    if (typeof window.getFamilyTreeData !== "function") {
                        families = data;
                        document.getElementById("import-tree").hidden = true;
                        renderFamilyOptions();
                        showStatus("Përditëso script.js në faqen e publikuar për të ngarkuar familjet që mungojnë.", true);
                        return;
                    }

                    const originalFamilies = window.getFamilyTreeData();
                    const cloudNames = new Set(data.map(family => family.name));
                    const missingCount = originalFamilies.filter(family => !cloudNames.has(family.name)).length;
                    families = mergeFamilyTrees(data);
                    document.getElementById("import-tree").hidden = missingCount === 0;
                    document.getElementById("import-tree").textContent = missingCount
                        ? `Ngarko familjet që mungojnë (${missingCount})`
                        : "Të gjitha familjet u ngarkuan";
                    renderFamilyOptions();
                    if (missingCount) {
                        showStatus(`Po shfaqen të gjitha familjet. ${missingCount} familje ende mungojnë në Firebase; kliko butonin për t’i shtuar.`, false);
                    } else {
                        showStatus("Të gjitha familjet dhe ndryshimet u ngarkuan nga Firebase.", false);
                    }
                }, error => showStatus(`Nuk u lexuan të dhënat: ${error.message}`, true));
            } else if (user) {
                showStatus("Kjo llogari nuk është administratore. Hyr me jeton.elezi01@gmail.com.", true);
            } else {
                showStatus("Hyr me Google për të administruar trungun.", false);
            }
        });
    } catch (error) {
        showStatus(`Firebase nuk u inicializua: ${error.message}`, true);
    }
}
