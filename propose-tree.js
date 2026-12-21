import { isFirebaseConfigured, mergeFamilyTrees, watchFamilyTrees } from "./family-cloud.js";

const WHATSAPP_PHONE = "38972722060";
const status = document.getElementById("proposal-status");
const choosePanel = document.getElementById("choose-panel");
const treePanel = document.getElementById("tree-panel");
const actionsPanel = document.getElementById("actions-panel");
const formPanel = document.getElementById("form-panel");
const searchInput = document.getElementById("member-search");
const searchResults = document.getElementById("member-search-results");
const familyList = document.getElementById("family-list");
const breadcrumb = document.getElementById("proposal-breadcrumb");
const childrenGrid = document.getElementById("tree-children");
const currentFamilyName = document.getElementById("current-family-name");
const currentPersonName = document.getElementById("current-person-name");
const currentPersonDescription = document.getElementById("current-person-description");
const usePersonButton = document.getElementById("use-person");
const targetTitle = document.getElementById("proposal-target-title");
const targetLineage = document.getElementById("proposal-target-lineage");
const proposalForm = document.getElementById("proposal-form");
const editFields = document.getElementById("edit-fields");
const addFields = document.getElementById("add-fields");
const editedName = document.getElementById("edited-name");
const editedDescription = document.getElementById("edited-description");
const clearDescription = document.getElementById("clear-description");
const newMembersRoot = document.getElementById("new-members-root");
const rootChildControls = document.getElementById("root-child-controls");
const formError = document.getElementById("form-error");

let families = window.getFamilyTreeData();
let activeFamilyIndex = -1;
let activePath = [];
let target = null;
let proposalMode = "";

function showStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("error", Boolean(isError));
    status.hidden = !message;
}

function getAtPath(family, path) {
    return path.reduce((node, index) => node && node.children && node.children[index], family);
}

function visitNodes(nodes, callback, path) {
    nodes.forEach((node, index) => {
        const nodePath = [...path, index];
        callback(node, nodePath);
        if (Array.isArray(node.children)) visitNodes(node.children, callback, nodePath);
    });
}

function activeFamily() {
    return families[activeFamilyIndex];
}

function currentPerson() {
    const family = activeFamily();
    return family ? getAtPath(family, activePath) : null;
}

function lineageFor(family, path) {
    const names = [family.name];
    let node = family;
    path.forEach(index => {
        node = node.children && node.children[index];
        if (node) names.push(node.name);
    });
    return names;
}

function scrollToPanel(panel) {
    const top = panel.getBoundingClientRect().top + window.scrollY - 100;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

function showTree(familyIndex, path) {
    activeFamilyIndex = familyIndex;
    activePath = path.slice();
    choosePanel.hidden = true;
    treePanel.hidden = false;
    actionsPanel.hidden = true;
    formPanel.hidden = true;
    searchResults.hidden = true;
    renderTree();
    scrollToPanel(treePanel);
}

function renderFamilyList() {
    familyList.replaceChildren();
    families.forEach((family, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "proposal-family-button";
        button.textContent = family.name;
        button.addEventListener("click", () => showTree(index, []));
        familyList.appendChild(button);
    });
}

function renderBreadcrumb(family) {
    breadcrumb.replaceChildren();
    const entries = [{ name: family.name, path: [] }];
    let node = family;
    activePath.forEach((index, depth) => {
        node = node.children && node.children[index];
        if (node) entries.push({ name: node.name, path: activePath.slice(0, depth + 1) });
    });

    entries.forEach((entry, index) => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = entry.name;
        button.disabled = index === entries.length - 1;
        button.addEventListener("click", () => showTree(activeFamilyIndex, entry.path));
        item.appendChild(button);
        breadcrumb.appendChild(item);
    });
}

function renderTree() {
    const family = activeFamily();
    const person = currentPerson();
    childrenGrid.replaceChildren();
    if (!family || !person) return;

    currentFamilyName.textContent = `Familja: ${family.name}`;
    currentPersonName.textContent = person.name;
    currentPersonDescription.textContent = person.description || "";
    currentPersonDescription.hidden = !person.description;
    usePersonButton.textContent = `Zgjidh ${person.name}`;
    renderBreadcrumb(family);

    const children = Array.isArray(person.children) ? person.children : [];
    if (!children.length) {
        const empty = document.createElement("p");
        empty.className = "proposal-muted";
        empty.textContent = "Nuk ka anëtarë të regjistruar nën këtë degë.";
        childrenGrid.appendChild(empty);
        return;
    }

    children.forEach((child, index) => {
        const path = activePath.concat(index);
        const card = document.createElement("article");
        const name = document.createElement("h3");
        const description = document.createElement("p");
        const actions = document.createElement("div");
        const open = document.createElement("button");
        const choose = document.createElement("button");

        card.className = "proposal-person-card";
        name.textContent = child.name;
        description.textContent = child.description || "";
        description.hidden = !child.description;
        actions.className = "proposal-person-actions";

        open.type = "button";
        open.className = "secondary";
        open.textContent = "Shfleto degën";
        open.addEventListener("click", () => showTree(activeFamilyIndex, path));

        choose.type = "button";
        choose.textContent = `Zgjidh ${child.name}`;
        choose.addEventListener("click", () => chooseTarget(activeFamilyIndex, path));

        actions.append(open, choose);
        card.append(name, description, actions);
        childrenGrid.appendChild(card);
    });
}

function searchMembers() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    searchResults.replaceChildren();
    if (query.length < 2) {
        searchResults.hidden = true;
        return;
    }

    const matches = [];
    families.forEach((family, familyIndex) => {
        visitNodes(family.children || [], (member, path) => {
            if (!member.name.toLocaleLowerCase().includes(query)) return;
            matches.push({
                familyIndex,
                path,
                member,
                lineage: lineageFor(family, path)
            });
        }, []);
    });

    searchResults.hidden = false;
    if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "proposal-muted";
        empty.textContent = "Nuk u gjet asnjë anëtar me këtë emër.";
        searchResults.appendChild(empty);
        return;
    }

    matches.slice(0, 40).forEach(match => {
        const button = document.createElement("button");
        const name = document.createElement("strong");
        const context = document.createElement("small");
        button.type = "button";
        button.className = "proposal-search-result";
        name.textContent = match.member.name;
        context.textContent = `Dega: ${match.lineage.join(" > ")}`;
        button.append(name, context);
        button.addEventListener("click", () => showTree(match.familyIndex, match.path));
        searchResults.appendChild(button);
    });
}

function chooseTarget(familyIndex, path) {
    const family = families[familyIndex];
    if (!family) return;
    const person = getAtPath(family, path);
    if (!person) return;

    target = { familyIndex, path: path.slice(), person };
    targetTitle.textContent = `Personi i zgjedhur: ${person.name}`;
    targetLineage.textContent = `Familja dhe dega: ${lineageFor(family, path).join(" > ")}`;
    actionsPanel.hidden = false;
    formPanel.hidden = true;
    treePanel.hidden = true;
    choosePanel.hidden = true;
    scrollToPanel(actionsPanel);
}

function showChooser() {
    target = null;
    choosePanel.hidden = false;
    treePanel.hidden = true;
    actionsPanel.hidden = true;
    formPanel.hidden = true;
    searchResults.hidden = true;
    searchInput.value = "";
    scrollToPanel(choosePanel);
}

function showProposalForm(mode) {
    proposalMode = mode;
    proposalForm.reset();
    formError.hidden = true;
    editFields.hidden = mode !== "edit";
    addFields.hidden = mode !== "add";
    editFields.querySelectorAll("input, textarea").forEach(input => {
        input.disabled = mode !== "edit";
    });
    addFields.querySelectorAll("input, textarea").forEach(input => {
        input.disabled = mode !== "add";
    });
    if (mode === "edit") {
        editedName.value = target.person.name;
        editedDescription.value = target.person.description || "";
        clearDescription.checked = false;
    } else {
        newMembersRoot.replaceChildren();
        setupChildrenEditor(rootChildControls, newMembersRoot, target.person.name);
    }
    formPanel.hidden = false;
    scrollToPanel(formPanel);
}

function setupChildrenEditor(controls, list, parentNameInput) {
    controls.replaceChildren();
    const count = document.createElement("span");
    const addSon = document.createElement("button");
    const addDaughter = document.createElement("button");
    count.className = "proposal-count";
    addSon.type = "button";
    function updateLabels() {
        const parentName = typeof parentNameInput === "string"
            ? parentNameInput
            : parentNameInput.value.trim();
        const parentLabel = parentName || "këtë emër";
        addSon.textContent = `+ Shto djalë nën ${parentLabel}`;
        addDaughter.textContent = `+ Shto vajzë nën ${parentLabel}`;
    }

    addDaughter.type = "button";

    function updateCount() {
        const sons = list.querySelectorAll(':scope > [data-gender="son"]').length;
        const daughters = list.querySelectorAll(':scope > [data-gender="daughter"]').length;
        count.textContent = `Djem: ${sons} · Vajza: ${daughters}`;
    }

    addSon.addEventListener("click", () => addMember(list, "son", updateCount));
    addDaughter.addEventListener("click", () => addMember(list, "daughter", updateCount));
    if (typeof parentNameInput !== "string") parentNameInput.addEventListener("input", updateLabels);
    controls.append(count, addSon, addDaughter);
    updateLabels();
    updateCount();
}

function addMember(list, gender, onChange) {
    const card = document.createElement("section");
    const heading = document.createElement("div");
    const title = document.createElement("h4");
    const remove = document.createElement("button");
    const nameLabel = document.createElement("label");
    const nameInput = document.createElement("input");
    const descriptionLabel = document.createElement("label");
    const descriptionInput = document.createElement("textarea");
    const nestedList = document.createElement("div");
    const nestedControls = document.createElement("div");

    card.className = "proposal-member";
    card.dataset.gender = gender;
    heading.className = "proposal-member-heading";
    title.textContent = gender === "son" ? "Djalë" : "Vajzë";
    remove.type = "button";
    remove.textContent = "Hiq";
    remove.addEventListener("click", () => {
        card.remove();
        onChange();
    });

    nameLabel.textContent = "Emri";
    nameLabel.className = "proposal-name-label";
    nameInput.type = "text";
    nameInput.maxLength = 160;
    nameInput.required = true;
    nameInput.className = "proposal-member-name";
    nameLabel.appendChild(nameInput);

    descriptionLabel.textContent = "Përshkrimi (opsional)";
    descriptionLabel.className = "proposal-description-label";
    descriptionInput.maxLength = 20000;
    descriptionInput.className = "proposal-member-description";
    descriptionLabel.appendChild(descriptionInput);

    heading.append(title, remove);
    card.append(heading, nameLabel);
    if (gender === "daughter") {
        const marriageLabel = document.createElement("label");
        const marriageInput = document.createElement("input");
        marriageLabel.textContent = "Ku është martuar? (opsionale)";
        marriageLabel.className = "proposal-marriage-label";
        marriageInput.type = "text";
        marriageInput.maxLength = 300;
        marriageInput.className = "proposal-member-marriage";
        marriageLabel.appendChild(marriageInput);
        card.appendChild(marriageLabel);
    }
    card.append(descriptionLabel);

    nestedList.className = "proposal-member-list proposal-nested";
    nestedControls.className = "proposal-child-controls";
    setupChildrenEditor(nestedControls, nestedList, nameInput);
    card.append(nestedList, nestedControls);
    list.appendChild(card);
    onChange();
}

function readProposedMembers(list) {
    return Array.from(list.children).map(card => {
        const name = card.querySelector(":scope > .proposal-name-label .proposal-member-name").value.trim();
        if (!name) throw new Error("Plotëso emrin e secilit anëtar të propozuar.");
        const marriageInput = card.querySelector(":scope > .proposal-marriage-label .proposal-member-marriage");
        return {
            gender: card.dataset.gender,
            name,
            description: card.querySelector(":scope > .proposal-description-label .proposal-member-description").value.trim(),
            marriagePlace: marriageInput ? marriageInput.value.trim() : "",
            children: readProposedMembers(card.querySelector(".proposal-nested"))
        };
    });
}

function appendMemberLines(lines, members, depth) {
    members.forEach(member => {
        const indent = "  ".repeat(depth);
        const gender = member.gender === "son" ? "Djalë" : "Vajzë";
        lines.push(`${indent}- ${gender}: ${member.name}`);
        if (member.marriagePlace) lines.push(`${indent}  Martuar në: ${member.marriagePlace}`);
        if (member.description) lines.push(`${indent}  Përshkrimi: ${member.description}`);
        if (member.children.length) appendMemberLines(lines, member.children, depth + 1);
    });
}

function buildMessage() {
    const family = families[target.familyIndex];
    const currentLineage = lineageFor(family, target.path).join(" > ");
    const lines = [
        "Përshëndetje, dua të propozoj një përditësim për trungun familjar Strimnica.",
        "",
        `Familja: ${family.name}`,
        `Personi / prindi: ${target.person.name}`,
        `Rruga ekzistuese: ${currentLineage}`
    ];

    if (proposalMode === "edit") {
        const proposedName = editedName.value.trim();
        const proposedDescription = clearDescription.checked ? "" : editedDescription.value.trim();
        const currentDescription = target.person.description || "";
        if (!proposedName) throw new Error("Emri nuk mund të jetë bosh.");
        if (proposedName === target.person.name && proposedDescription === currentDescription) {
            throw new Error("Nuk ka ndryshime të reja për t'u propozuar.");
        }
        lines.push("", "PROPOZIM: NDRYSHIM");
        lines.push(`Emri aktual: ${target.person.name}`);
        if (proposedName !== target.person.name) lines.push(`Emri i propozuar: ${proposedName}`);
        if (proposedDescription !== currentDescription) {
            lines.push(`Përshkrimi i propozuar: ${proposedDescription || "[të hiqet]"}`);
        }
    } else {
        const members = readProposedMembers(newMembersRoot);
        if (!members.length) throw new Error("Shto të paktën një djalë ose vajzë në propozim.");
        lines.push("", "PROPOZIM: SHTIM I DEGËS");
        appendMemberLines(lines, members, 0);
    }

    lines.push("", "Ju lutem shqyrtojeni propozimin para publikimit.");
    return lines.join("\n");
}

function startCloudListener() {
    try {
        if (!isFirebaseConfigured()) return;
        watchFamilyTrees(cloudFamilies => {
            if (!cloudFamilies.length) return;
            families = mergeFamilyTrees(window.getFamilyTreeData(), cloudFamilies);
            renderFamilyList();
            if (activeFamilyIndex >= 0) renderTree();
            if (target) {
                const updatedPerson = getAtPath(families[target.familyIndex], target.path);
                if (!updatedPerson || updatedPerson.name !== target.person.name) {
                    showChooser();
                    showStatus("Të dhënat e trungut u përditësuan. Zgjidhe sërish personin përpara propozimit.", false);
                    return;
                }
                target.person = updatedPerson;
            }
            showStatus("", false);
        }, error => {
            showStatus(`Të dhënat online nuk u ngarkuan: ${error.message}. Po shfaqet versioni i ruajtur në faqe.`, true);
        });
    } catch (error) {
        showStatus(`Firebase nuk u inicializua: ${error.message}. Po shfaqet versioni i ruajtur në faqe.`, true);
    }
}

document.getElementById("use-person").addEventListener("click", () => chooseTarget(activeFamilyIndex, activePath));
document.getElementById("choose-another").addEventListener("click", showChooser);
document.getElementById("change-target").addEventListener("click", showChooser);
document.getElementById("back-to-actions").addEventListener("click", () => {
    formPanel.hidden = true;
    actionsPanel.hidden = false;
});
document.getElementById("edit-proposal").addEventListener("click", () => showProposalForm("edit"));
document.getElementById("add-proposal").addEventListener("click", () => showProposalForm("add"));
searchInput.addEventListener("input", searchMembers);
proposalForm.addEventListener("submit", event => {
    event.preventDefault();
    formError.hidden = true;
    try {
        const message = buildMessage();
        const url = `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(message)}`;
        window.location.assign(url);
    } catch (error) {
        formError.textContent = error.message;
        formError.hidden = false;
    }
});

renderFamilyList();
startCloudListener();
