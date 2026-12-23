(() => {
    const scriptUrl = document.currentScript?.src;
    const logoUrl = scriptUrl
        ? new URL("Logo/Logo Infinity.png", scriptUrl).href
        : "Logo/Logo Infinity.png";

    const style = document.createElement("style");
    style.textContent = `
        .sticky-sponsor {
            position: fixed;
            bottom: 24px;
            right: 24px;
            width: 260px;
            min-height: 170px;
            padding: 20px 24px 18px;
            border: 3px solid #1d4ed8;
            border-radius: 28px;
            background: #fff;
            box-shadow: 0 16px 40px rgba(0,0,0,.20);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 10px;
            z-index: 10000;
            text-decoration: none;
            transition: .3s ease;
        }
        .sticky-sponsor:hover {
            transform: translateY(-5px);
            box-shadow: 0 22px 48px rgba(29,78,216,.28);
        }
        .sticky-sponsor:focus-visible {
            outline: 4px solid rgba(29,78,216,.35);
            outline-offset: 4px;
        }
        .sticky-sponsor .sticky-label {
            color: #252525;
            font: 900 13px/1.2 Inter, Arial, sans-serif;
            letter-spacing: 3px;
            text-transform: uppercase;
            text-align: center;
            position: relative;
            padding-bottom: 13px;
        }
        .sticky-sponsor .sticky-label::after {
            content: "";
            position: absolute;
            bottom: 0;
            left: 50%;
            width: 42px;
            height: 4px;
            transform: translateX(-50%);
            border-radius: 999px;
            background: #13a0ff;
        }
        .sticky-sponsor .sticky-logo-container,
        .sticky-sponsor { overflow: visible; }
        .sticky-sponsor .sticky-logo-container {
            width: 100%;
            height: 82px;
            display: grid;
            place-items: center;
        }
        .sticky-sponsor .sticky-logo {
            width: 155px;
            max-height: 82px;
            height: auto;
            object-fit: contain;
            transform: none;
        }
        @media (max-width: 768px) {
            .sticky-sponsor { width: 170px; min-height: 112px; bottom: 12px; right: 12px; padding: 12px 14px; border-width: 2px; border-radius: 20px; }
            .sticky-sponsor .sticky-label { font-size: 9px; letter-spacing: 1.8px; padding-bottom: 8px; }
            .sticky-sponsor .sticky-label::after { width: 30px; height: 3px; }
            .sticky-sponsor .sticky-logo-container { height: 54px; }
            .sticky-sponsor .sticky-logo { width: 110px; max-height: 54px; }
        }
    `;
    document.head.appendChild(style);

    let sponsor = document.querySelector(".sticky-sponsor");
    if (!sponsor) {
        sponsor = document.createElement("a");
        sponsor.className = "sticky-sponsor";
        document.body.appendChild(sponsor);
    }

    sponsor.href = "https://www.infinity-production.com";
    sponsor.target = "_blank";
    sponsor.rel = "noopener";
    sponsor.setAttribute("aria-label", "Infinity Production");

    sponsor.innerHTML = `
        <span class="sticky-label">Sponsorët tanë</span>
        <span class="sticky-logo-container">
            <img class="sticky-logo" src="${logoUrl}" alt="Infinity Production">
        </span>
    `;
})();
