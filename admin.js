import {
    importExistingTrees,
    isAuthorizedAdmin,
    isFirebaseConfigured,
    mergeFamilyTrees,
    saveFamilyTree,
    signInWithGoogle,
    signOutAdmin,
    watchAdminAuth,
    watchFamilyTrees,
    watchNews,
    uploadNewsImages,
    saveNews,
    deleteNews,
    updateNews,
    watchBusinesses,
    uploadBusinessLogo,
    saveBusiness,
    deleteBusiness,
    updateBusiness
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
let stopWatchingNews = null;
let stopWatchingBusinesses = null;
let editingNewsId = null;
let editingBusinessId = null;

const tabFamily = document.getElementById("tab-family");
const tabNews = document.getElementById("tab-news");
const tabBusiness = document.getElementById("tab-business");
const familyEditor = document.getElementById("family-editor");
const newsEditor = document.getElementById("news-editor");
const businessEditor = document.getElementById("business-editor");
const newsForm = document.getElementById("news-form");
const newsTitle = document.getElementById("news-title");
const newsCategory = document.getElementById("news-category");
const newsText = document.getElementById("news-text");
const newsImages = document.getElementById("news-images");
const newsSubmit = document.getElementById("news-submit");
const newsAdminItems = document.getElementById("news-admin-items");

function switchAdminTab(tab) {
    tabFamily.classList.toggle("active", tab === "family");
    tabNews.classList.toggle("active", tab === "news");
    tabBusiness.classList.toggle("active", tab === "business");
    familyEditor.hidden = tab !== "family";
    newsEditor.hidden = tab !== "news";
    businessEditor.hidden = tab !== "business";
}

tabFamily.addEventListener("click", () => switchAdminTab("family"));
tabNews.addEventListener("click", () => switchAdminTab("news"));
tabBusiness.addEventListener("click", () => switchAdminTab("business"));

function formatNewsDate(news) {
    const value = news.createdAt?.toMillis ? news.createdAt.toMillis() : Date.parse(news.date || news.createdAt || "");
    return Number.isFinite(value) ? new Intl.DateTimeFormat("sq-AL", { day: "numeric", month: "long", year: "numeric" }).format(value) : "Pa datë";
}

function renderAdminNews(items) {
    newsAdminItems.replaceChildren();
    if (!items.length) {
        const empty = document.createElement("p");
        empty.textContent = "Nuk ka ende lajme të publikuara.";
        newsAdminItems.appendChild(empty);
        return;
    }

    items.forEach(news => {
        const card = document.createElement("article");
        const title = document.createElement("h3");
        const meta = document.createElement("p");
        const actions = document.createElement("div");
        const edit = document.createElement("button");
        const remove = document.createElement("button");
        card.className = "news-admin-item";
        actions.className = "news-admin-actions";
        title.textContent = news.title;
        meta.textContent = `${news.category || "Lajmet e Fundit"} · ${formatNewsDate(news)}`;
        edit.type = "button";
        edit.className = "edit-button";
        edit.textContent = "Modifiko";
        edit.addEventListener("click", () => {
            editingNewsId = news.id;
            newsTitle.value = news.title || "";
            newsCategory.value = news.category || "";
            newsText.value = news.text || "";
            newsImages.value = "";
            newsSubmit.textContent = "Ruaj ndryshimet";
            newsTitle.focus();
        });
        remove.type = "button";
        remove.textContent = "Fshi lajmin";
        remove.addEventListener("click", async () => {
            if (!window.confirm(`Të fshihet lajmi "${news.title}"?`)) return;
            try {
                await deleteNews(news);
                showStatus("Lajmi u fshi.", false);
            } catch (error) {
                showStatus(`Fshirja dështoi: ${error.message}`, true);
            }
        });
        actions.append(edit, remove);
        card.append(title, meta, actions);
        newsAdminItems.appendChild(card);
    });
}

newsForm.addEventListener("submit", async event => {
    event.preventDefault();
    const title = newsTitle.value.trim();
    const text = newsText.value.trim();
    if (!title || !text) {
        showStatus("Titulli dhe teksti janë të detyrueshëm.", true);
        return;
    }

    newsSubmit.disabled = true;
    try {
        const imageUrls = await uploadNewsImages(newsImages.files);
        const category = newsCategory.value.trim();
        const payload = {
            title,
            text,
            category: category || "Lajmet e Fundit",
            ...(imageUrls.length ? { imageUrls } : {})
        };
        if (editingNewsId) {
            await updateNews(editingNewsId, payload);
            editingNewsId = null;
            newsSubmit.textContent = "Publiko lajmin";
            showStatus("Lajmi u modifikua me sukses.", false);
        } else {
            await saveNews(payload);
            showStatus("Lajmi u publikua me sukses.", false);
        }
        newsForm.reset();
    } catch (error) {
        showStatus(`Publikimi dështoi: ${error.message}`, true);
    } finally {
        newsSubmit.disabled = false;
    }
});

const businessForm = document.getElementById("business-form");
const businessLogo = document.getElementById("business-logo");
const businessName = document.getElementById("business-name");
const businessCategory = document.getElementById("business-category");
const businessOwner = document.getElementById("business-owner");
const businessFacebook = document.getElementById("business-facebook");
const businessWebsite = document.getElementById("business-website");
const businessSubmit = document.getElementById("business-submit");
const businessAdminItems = document.getElementById("business-admin-items");

function renderAdminBusinesses(items) {
    businessAdminItems.replaceChildren();
    if (!items.length) {
        const empty = document.createElement("p");
        empty.textContent = "Nuk ka ende biznese të publikuara.";
        businessAdminItems.appendChild(empty);
        return;
    }

    items.forEach(business => {
        const card = document.createElement("article");
        card.className = "business-admin-item";
        if (business.logoUrl) {
            const image = document.createElement("img");
            image.src = business.logoUrl;
            image.alt = business.name;
            card.appendChild(image);
        }
        const title = document.createElement("h3");
        title.textContent = business.name;
        const meta = document.createElement("p");
        meta.textContent = `${business.category} · ${business.owner}`;
        const actions = document.createElement("div");
        actions.className = "business-admin-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "edit-button";
        edit.textContent = "Modifiko";
        edit.addEventListener("click", () => {
            editingBusinessId = business.id;
            businessName.value = business.name || "";
            businessCategory.value = business.category || "";
            businessOwner.value = business.owner || "";
            businessFacebook.value = business.facebook || "";
            businessWebsite.value = business.website || "";
            businessLogo.value = "";
            for (let index = 1; index <= 3; index++) {
                const contact = (business.contacts || [])[index - 1];
                document.getElementById(`business-contact-label-${index}`).value = contact?.label || "";
                document.getElementById(`business-contact-${index}`).value = contact?.phone || "";
            }
            businessSubmit.textContent = "Ruaj ndryshimet";
            businessName.focus();
        });
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Fshi biznesin";
        remove.addEventListener("click", async () => {
            if (!window.confirm(`Të fshihet "${business.name}"?`)) return;
            try {
                await deleteBusiness(business);
                showStatus("Biznesi u fshi.", false);
            } catch (error) {
                showStatus(`Fshirja dështoi: ${error.message}`, true);
            }
        });
        actions.append(edit, remove);
        card.append(title, meta, actions);
        businessAdminItems.appendChild(card);
    });
}

businessForm.addEventListener("submit", async event => {
    event.preventDefault();
    const name = businessName.value.trim();
    const category = businessCategory.value.trim();
    const owner = businessOwner.value.trim();
    if (!name || !category || !owner) {
        showStatus("Emri i kompanisë, kategorija dhe pronari janë të detyrueshëm.", true);
        return;
    }

    const contacts = [];
    for (let index = 1; index <= 3; index++) {
        const label = document.getElementById(`business-contact-label-${index}`).value.trim();
        const phone = document.getElementById(`business-contact-${index}`).value.trim();
        if (phone) contacts.push({ label: label || `Kontakt ${index}`, phone });
    }

    businessSubmit.disabled = true;
    try {
        const logoUrl = await uploadBusinessLogo(businessLogo.files[0]);
        const payload = {
            name,
            category,
            owner,
            contacts,
            facebook: businessFacebook.value.trim(),
            website: businessWebsite.value.trim(),
            ...(logoUrl ? { logoUrl } : {})
        };
        if (editingBusinessId) {
            await updateBusiness(editingBusinessId, payload);
            editingBusinessId = null;
            businessSubmit.textContent = "Shto biznesin";
            showStatus("Biznesi u modifikua me sukses.", false);
        } else {
            await saveBusiness(payload);
            showStatus("Biznesi u publikua me sukses.", false);
        }
        businessForm.reset();
    } catch (error) {
        showStatus(`Shtimi dështoi: ${error.message}`, true);
    } finally {
        businessSubmit.disabled = false;
    }
});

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
                if (stopWatchingNews) stopWatchingNews();
                stopWatchingNews = watchNews(renderAdminNews, error =>
                    showStatus(`Nuk u lexuan lajmet: ${error.message}`, true)
                );
                if (stopWatchingBusinesses) stopWatchingBusinesses();
                stopWatchingBusinesses = watchBusinesses(renderAdminBusinesses, error =>
                    showStatus(`Nuk u lexuan bizneset: ${error.message}`, true)
                );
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
                    families = mergeFamilyTrees(window.getFamilyTreeData(), data);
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
