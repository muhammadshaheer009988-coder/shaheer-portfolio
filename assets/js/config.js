/* ============================================================
   MUHAMMAD SHAHEER — PORTFOLIO CONFIGURATION (V2)
   ------------------------------------------------------------
   Edit this file to update the public website. No build step needed.
   The Node backend (server/) seeds its SQLite database from this file
   on first run, then the admin dashboard becomes the source of truth.
   Never add fake projects, clients, degrees or experience here.

   SKILL HONESTY RULE
   ------------------
   All taxonomy categories are listed, but skills are only published
   when enabled:true. Enabled skills below are the ones already curated
   for this portfolio. Anything else stays hidden until it is genuinely
   verified and enabled from the admin dashboard.
   No percentages or proficiency scores are ever generated.
   ============================================================ */

const SITE_CONFIG = {
  /* ------------------------------ IDENTITY ------------------------------ */
  identity: {
    name: "Muhammad Shaheer",
    monogram: "MS",
    title: "Full Stack Web Developer",
    location: "Pakistan",
    tagline: "Turning Ideas Into Powerful Digital Experiences.",
    description:
      "I build modern, responsive, scalable, and secure digital experiences, combining elegant frontend interfaces with powerful backend systems.",
    heroHeadline: "Building Digital Experiences Beyond Expectations.",
    heroText:
      "From beautiful user interfaces to powerful backend architectures, I develop complete digital solutions that transform ideas into reality.",
    positions: [
      "Full Stack Web Developer",
      "Frontend Developer",
      "Backend Developer",
      "Web Application Developer",
      "E-Commerce Developer",
      "API & Database Developer",
    ],
    availability:
      "Open to international freelance projects, remote opportunities, collaborations and professional development opportunities.",

    email: "", // TODO: e.g. "hello@muhammadshaheer.com"
    phone: "", // optional, display format e.g. "+92 300 1234567"
    photo: "", // e.g. "assets/img/profile.jpg" — leave empty for monogram card
    cv: "", // e.g. "assets/files/Muhammad-Shaheer-CV.pdf" — leave empty to hide CV buttons
  },

  /* ------------------------------ SOCIAL LINKS ------------------------------ */
  /* Leave a link empty ("") to hide it everywhere on the site. */
  socials: {
    github: "", // TODO: "https://github.com/your-username"
    linkedin: "", // TODO: "https://linkedin.com/in/your-username"
    facebook: "",
    whatsapp: "", // WhatsApp number, digits only: e.g. "923001234567"
    twitter: "",
  },

  /* ------------------------------ SITE SETTINGS ------------------------------ */
  site: {
    url: "https://shaheer.dev", // TODO: your domain (used for canonical + sitemap)
    /* The bundled Node backend exposes these endpoints. When the site is
       served by the backend, submissions are stored in SQLite and the
       admin dashboard can review them. Never claim success before the
       server responds with a success status. */
    contentEndpoint: "/api/content",
    formEndpoint: "/api/inquiries",
    contactEndpoint: "/api/contact",
    formAccessKey: "", // optional shared key for non-browser clients
  },

  /* ------------------------------ SKILL CATEGORIES ------------------------------ */
  /* Category order drives the 3D skill explorer tabs. */
  skillCategories: [
    { key: "frontend", label: "Frontend", glyph: "</>", icon: "code", blurb: "Interfaces that feel as good as they look." },
    { key: "backend", label: "Backend", glyph: "{ }", icon: "server", blurb: "Reliable server logic, APIs and auth flows." },
    { key: "databases", label: "Databases", glyph: "DB", icon: "database", blurb: "Structured data, modelled with intent." },
    { key: "security", label: "Security", glyph: "◈", icon: "shield", blurb: "Built-in protection, not an afterthought." },
    { key: "fullstack", label: "Full Stack", glyph: "∞", icon: "layers", blurb: "Complete products, end to end." },
    { key: "apis", label: "APIs & Integrations", glyph: "⇄", icon: "api", blurb: "Systems that talk to each other safely." },
    { key: "devops", label: "DevOps", glyph: "▣", icon: "cloud", blurb: "From local build to production release." },
    { key: "engineering", label: "Software Engineering", glyph: "⌘", icon: "terminal", blurb: "Craft, clarity and maintainability." },
    { key: "design", label: "Design", glyph: "✦", icon: "brush", blurb: "Interfaces with structure and taste." },
    { key: "tools", label: "Tools", glyph: "⚙", icon: "settings", blurb: "A focused, professional workflow." },
  ],

  /* ------------------------------ SKILLS ------------------------------ */
  /* Each skill: { name, icon, description, enabled, learning?, experience? }
     learning:true marks a skill that is actively being studied.
     experience: optional short note shown in the detail panel. */
  skills: {
    frontend: [
      { name: "HTML5", icon: "code", description: "Semantic, accessible document structure.", enabled: true },
      { name: "CSS3", icon: "brush", description: "Modern layout, styling and visual effects.", enabled: true },
      { name: "JavaScript", icon: "code", description: "Core language for interactive interfaces.", enabled: true },
      { name: "TypeScript", icon: "code", description: "Typed JavaScript for safer application code.", enabled: true },
      { name: "React.js", icon: "layers", description: "Component-driven UI development.", enabled: true },
      { name: "Next.js", icon: "layers", description: "React framework with routing, SSR and SSG.", enabled: true },
      { name: "Vue.js", icon: "layers", description: "Progressive framework for interactive interfaces.", enabled: false },
      { name: "Angular", icon: "layers", description: "Opinionated TypeScript application framework.", enabled: false },
      { name: "Svelte", icon: "layers", description: "Compile-time UI framework with minimal runtime.", enabled: false },
      { name: "Tailwind CSS", icon: "brush", description: "Utility-first styling system.", enabled: true },
      { name: "Bootstrap", icon: "grid", description: "Prebuilt responsive component framework.", enabled: false },
      { name: "Sass", icon: "brush", description: "CSS preprocessor for structured stylesheets.", enabled: false },
      { name: "Responsive Web Design", icon: "browser", description: "Layouts that adapt cleanly across screen sizes.", enabled: true },
      { name: "Mobile-First Development", icon: "browser", description: "Designing from small screens upward.", enabled: true },
      { name: "CSS Grid", icon: "grid", description: "Two-dimensional layout system.", enabled: true },
      { name: "Flexbox", icon: "grid", description: "One-dimensional flexible layout model.", enabled: true },
      { name: "DOM Manipulation", icon: "code", description: "Reading and updating page structure at runtime.", enabled: true },
      { name: "Component-Based Architecture", icon: "layers", description: "Building interfaces from reusable pieces.", enabled: true },
      { name: "State Management", icon: "flow", description: "Managing shared application state predictably.", enabled: true },
      { name: "Redux", icon: "flow", description: "Predictable global state container for React.", enabled: false },
      { name: "Zustand", icon: "flow", description: "Lightweight React state store.", enabled: false },
      { name: "React Hooks", icon: "code", description: "Function-based React state and effects.", enabled: true },
      { name: "Server-Side Rendering", icon: "server", description: "Rendering markup on the server for speed and SEO.", enabled: true },
      { name: "Static Site Generation", icon: "browser", description: "Pre-rendering pages at build time.", enabled: true },
      { name: "Progressive Web Applications", icon: "browser", description: "Installable, offline-capable web applications.", enabled: false },
      { name: "Web Accessibility", icon: "eye", description: "Inclusive interfaces with semantic structure.", enabled: false },
      { name: "Cross-Browser Compatibility", icon: "grid", description: "Consistent behaviour across rendering engines.", enabled: false },
      { name: "UI/UX Implementation", icon: "brush", description: "Turning interface design into precise code.", enabled: true },
      { name: "Animation Development", icon: "sparkles", description: "Motion and transition engineering.", enabled: true },
      { name: "Framer Motion", icon: "sparkles", description: "Declarative animations for React.", enabled: false },
      { name: "GSAP", icon: "sparkles", description: "Professional-grade browser animation platform.", enabled: false },
      { name: "Three.js", icon: "layers", description: "3D graphics in the browser with WebGL.", enabled: false },
      { name: "WebGL", icon: "layers", description: "Low-level 3D rendering API.", enabled: false },
      { name: "Web Performance Optimization", icon: "bolt", description: "Faster loads and smoother interactions.", enabled: true },
    ],

    backend: [
      { name: "Node.js", icon: "server", description: "JavaScript runtime for server-side applications.", enabled: true },
      { name: "Express.js", icon: "server", description: "Minimal and flexible Node.js web framework.", enabled: true },
      { name: "NestJS", icon: "server", description: "Structured Node.js framework with TypeScript.", enabled: false },
      { name: "Python", icon: "terminal", description: "General-purpose language for backend services.", enabled: false },
      { name: "Django", icon: "server", description: "Batteries-included Python web framework.", enabled: false },
      { name: "Flask", icon: "server", description: "Lightweight Python web framework.", enabled: false },
      { name: "PHP", icon: "server", description: "Server-side language for web applications.", enabled: false },
      { name: "Laravel", icon: "server", description: "PHP application framework with an expressive toolkit.", enabled: false },
      { name: "Java", icon: "terminal", description: "Object-oriented language for large systems.", enabled: false },
      { name: "Spring Boot", icon: "server", description: "Java framework for production services.", enabled: false },
      { name: "C#", icon: "terminal", description: "Typed language for the .NET platform.", enabled: false },
      { name: "ASP.NET", icon: "server", description: "Microsoft framework for web APIs and apps.", enabled: false },
      { name: "REST API Development", icon: "api", description: "Designing predictable, resource-based APIs.", enabled: true },
      { name: "GraphQL", icon: "api", description: "Query language and runtime for APIs.", enabled: false },
      { name: "Server-Side Programming", icon: "server", description: "Business logic, I/O and request handling.", enabled: true },
      { name: "Backend Architecture", icon: "layers", description: "Organising server code for clarity and growth.", enabled: true },
      { name: "Business Logic", icon: "flow", description: "Encoding real-world rules reliably.", enabled: true },
      { name: "API Integration", icon: "api", description: "Connecting products to external services.", enabled: true },
      { name: "Middleware Development", icon: "server", description: "Reusable request pipelines and guards.", enabled: true },
      { name: "Webhooks", icon: "flow", description: "Event-driven communication between services.", enabled: false },
      { name: "Background Jobs", icon: "settings", description: "Queued and scheduled server work.", enabled: false },
      { name: "Caching", icon: "bolt", description: "Reusing expensive results safely.", enabled: false },
      { name: "WebSocket", icon: "flow", description: "Persistent real-time client-server connections.", enabled: false },
      { name: "Real-Time Applications", icon: "bolt", description: "Live updates and collaborative experiences.", enabled: false },
    ],

    databases: [
      { name: "MongoDB", icon: "database", description: "Document database for flexible schemas.", enabled: true },
      { name: "MySQL", icon: "database", description: "Relational database for structured data.", enabled: true },
      { name: "PostgreSQL", icon: "database", description: "Advanced open-source relational database.", enabled: true },
      { name: "SQLite", icon: "database", description: "Embedded relational database for small deployments.", enabled: true },
      { name: "Redis", icon: "bolt", description: "In-memory store for caching and sessions.", enabled: false },
      { name: "Firebase", icon: "cloud", description: "Managed backend and realtime database platform.", enabled: false },
      { name: "Supabase", icon: "cloud", description: "Open-source Postgres backend platform.", enabled: false },
      { name: "Database Design", icon: "database", description: "Planning entities, relationships and access patterns.", enabled: true },
      { name: "Database Architecture", icon: "layers", description: "Structuring data for integrity and scale.", enabled: true },
      { name: "Schema Design", icon: "grid", description: "Defining tables, types and constraints.", enabled: true },
      { name: "Data Modeling", icon: "flow", description: "Translating real-world rules into data structures.", enabled: true },
      { name: "CRUD Operations", icon: "database", description: "Create, read, update and delete workflows.", enabled: true },
      { name: "Database Optimization", icon: "bolt", description: "Tuning queries and structures for speed.", enabled: false },
      { name: "Database Indexing", icon: "bolt", description: "Accelerating lookups with the right indexes.", enabled: false },
      { name: "Database Migrations", icon: "flow", description: "Versioned, repeatable schema changes.", enabled: false },
      { name: "Database Backups", icon: "shield", description: "Recoverable copies and restore planning.", enabled: false },
      { name: "Data Validation", icon: "check", description: "Rejecting invalid data at every boundary.", enabled: true },
    ],

    security: [
      { name: "User Authentication", icon: "lock", description: "Verifying identity securely.", enabled: true },
      { name: "Login and Logout Systems", icon: "lock", description: "Safe credential and session lifecycles.", enabled: true },
      { name: "Registration Systems", icon: "user", description: "Account creation with validation and abuse controls.", enabled: true },
      { name: "Password Hashing", icon: "key", description: "Storing credentials as slow, salted hashes.", enabled: true },
      { name: "Session Management", icon: "shield", description: "Server-side sessions with safe expiration.", enabled: true },
      { name: "JWT Authentication", icon: "key", description: "Signed token-based authentication.", enabled: false },
      { name: "OAuth 2.0", icon: "key", description: "Delegated third-party authorisation.", enabled: false },
      { name: "Multi-Factor Authentication", icon: "shield", description: "A second verification factor for sensitive accounts.", enabled: true },
      { name: "Role-Based Access Control", icon: "users", description: "Permissions mapped to explicit roles.", enabled: true },
      { name: "Admin Authentication", icon: "lock", description: "Hardened, separate access for administration.", enabled: true },
      { name: "Access Control", icon: "shield", description: "Enforcing what each identity may do.", enabled: true },
      { name: "Input Validation", icon: "check", description: "Treating all external input as untrusted.", enabled: true },
      { name: "Secure API Development", icon: "api", description: "Authenticated, validated and rate-limited endpoints.", enabled: true },
      { name: "CSRF Protection", icon: "shield", description: "Preventing cross-site request forgery.", enabled: true },
      { name: "XSS Prevention", icon: "code", description: "Output encoding and safe rendering practices.", enabled: true },
      { name: "SQL Injection Prevention", icon: "database", description: "Parameterised queries and strict typing.", enabled: true },
      { name: "Rate Limiting", icon: "bolt", description: "Throttling abuse on sensitive endpoints.", enabled: true },
      { name: "Security Headers", icon: "shield", description: "CSP, frame and transport hardening headers.", enabled: true },
      { name: "Secure Cookies", icon: "key", description: "HttpOnly, SameSite and Secure cookie configuration.", enabled: true },
      { name: "Environment Variables", icon: "settings", description: "Keeping secrets out of source control.", enabled: true },
      { name: "Application Security", icon: "lock", description: "Practical defence across the whole application.", enabled: true },
      { name: "OWASP Security Principles", icon: "shield", description: "Industry guidance for web application defence.", enabled: false },
    ],

    fullstack: [
      { name: "Complete Web Applications", icon: "layers", description: "Products delivered from interface to database.", enabled: true },
      { name: "Frontend and Backend Integration", icon: "flow", description: "Connecting UI flows to server contracts.", enabled: true },
      { name: "E-Commerce Platforms", icon: "cart", description: "Online stores with a complete buying journey.", enabled: true },
      { name: "Shopping Carts", icon: "cart", description: "Cart state, quantities and persistence.", enabled: true },
      { name: "Checkout Systems", icon: "card", description: "Address, shipping and payment steps.", enabled: true },
      { name: "Order Management", icon: "grid", description: "Order lifecycle, statuses and fulfilment.", enabled: true },
      { name: "Product Management", icon: "boxes", description: "Catalogue, variants and pricing.", enabled: true },
      { name: "Inventory Management", icon: "boxes", description: "Stock levels, suppliers and movement history.", enabled: false },
      { name: "Customer Management", icon: "users", description: "Customer records, history and follow-ups.", enabled: true },
      { name: "Admin Dashboards", icon: "grid", description: "Operational interfaces for internal teams.", enabled: true },
      { name: "Analytics Dashboards", icon: "chart", description: "Readable metrics and trend reporting.", enabled: false },
      { name: "CMS Development", icon: "file", description: "Editable content without touching code.", enabled: false },
      { name: "Booking Systems", icon: "calendar", description: "Availability, reservations and notifications.", enabled: false },
      { name: "Management Systems", icon: "settings", description: "Internal tools shaped around real workflows.", enabled: true },
      { name: "User Portals", icon: "users", description: "Self-service areas for customers or staff.", enabled: false },
      { name: "Payment Gateway Integration", icon: "card", description: "Secure checkout and subscription billing.", enabled: true },
      { name: "Third-Party Integrations", icon: "api", description: "Email, messaging, maps and external APIs.", enabled: true },
      { name: "Multi-Role Applications", icon: "users", description: "Different experiences for different roles.", enabled: true },
      { name: "Real-Time Applications", icon: "bolt", description: "Live updates without page refreshes.", enabled: false },
      { name: "SaaS Applications", icon: "cloud", description: "Subscribed, multi-tenant software products.", enabled: false },
    ],

    apis: [
      { name: "REST APIs", icon: "api", description: "Resource-oriented interfaces over HTTP.", enabled: true },
      { name: "GraphQL APIs", icon: "api", description: "Schema-driven, client-selected data fetching.", enabled: false },
      { name: "JSON", icon: "code", description: "Structured data exchange format.", enabled: true },
      { name: "HTTP", icon: "globe", description: "Methods, status codes, headers and caching.", enabled: true },
      { name: "API Authentication", icon: "key", description: "Keys, sessions and scoped access for APIs.", enabled: true },
      { name: "API Documentation", icon: "file", description: "Clear contracts for current and future consumers.", enabled: false },
      { name: "Postman", icon: "send", description: "Request testing and collection workflows.", enabled: true },
      { name: "Swagger / OpenAPI", icon: "file", description: "Machine-readable API specifications.", enabled: false },
      { name: "Third-Party APIs", icon: "globe", description: "Working within external providers' constraints.", enabled: false },
      { name: "Payment APIs", icon: "card", description: "Checkout, refunds and subscription events.", enabled: true },
      { name: "Email APIs", icon: "mail", description: "Transactional mail delivery and templates.", enabled: false },
      { name: "WhatsApp Integrations", icon: "whatsapp", description: "Business messaging and notification flows.", enabled: false },
      { name: "Webhook Integrations", icon: "flow", description: "Receiving and verifying event callbacks.", enabled: false },
      { name: "Error Handling", icon: "alert", description: "Consistent error contracts and recovery.", enabled: true },
      { name: "API Testing", icon: "check", description: "Verifying endpoints, edge cases and auth.", enabled: true },
    ],

    devops: [
      { name: "Git", icon: "git", description: "Version control for every change.", enabled: true },
      { name: "GitHub", icon: "github", description: "Remote repositories, issues and reviews.", enabled: true },
      { name: "GitLab", icon: "git", description: "Repository and CI platform.", enabled: false },
      { name: "GitHub Actions", icon: "settings", description: "Automated workflows on GitHub.", enabled: false },
      { name: "CI/CD", icon: "flow", description: "Repeatable build, test and release pipelines.", enabled: false },
      { name: "Docker", icon: "boxes", description: "Containerised, reproducible environments.", enabled: false },
      { name: "Linux", icon: "terminal", description: "Server administration fundamentals.", enabled: false },
      { name: "Nginx", icon: "server", description: "Reverse proxy and static file serving.", enabled: false },
      { name: "Vercel", icon: "cloud", description: "Managed hosting for Next.js frontends.", enabled: true },
      { name: "Netlify", icon: "cloud", description: "Static site and serverless hosting.", enabled: false },
      { name: "AWS", icon: "cloud", description: "Cloud infrastructure and services.", enabled: false },
      { name: "Google Cloud", icon: "cloud", description: "Google's cloud platform.", enabled: false },
      { name: "Azure", icon: "cloud", description: "Microsoft's cloud platform.", enabled: false },
      { name: "Domain Configuration", icon: "globe", description: "Connecting domains to live deployments.", enabled: false },
      { name: "DNS", icon: "globe", description: "Records, routing and propagation.", enabled: false },
      { name: "SSL / HTTPS", icon: "lock", description: "Encrypted transport and certificate renewal.", enabled: false },
      { name: "Environment Configuration", icon: "settings", description: "Per-environment settings without code changes.", enabled: true },
      { name: "Production Deployment", icon: "rocket", description: "Releasing and verifying live applications.", enabled: true },
      { name: "Application Monitoring", icon: "chart", description: "Watching health, errors and performance.", enabled: false },
      { name: "Logging", icon: "file", description: "Structured records for diagnosis and audit.", enabled: false },
      { name: "Server Configuration", icon: "server", description: "Securing and tuning production servers.", enabled: false },
      { name: "Cloud Hosting", icon: "cloud", description: "Running applications on managed infrastructure.", enabled: false },
    ],

    engineering: [
      { name: "Object-Oriented Programming", icon: "layers", description: "Modelling behaviour around objects and contracts.", enabled: false },
      { name: "Functional Programming", icon: "flow", description: "Composition and immutability where useful.", enabled: false },
      { name: "Data Structures", icon: "grid", description: "Choosing the right structure for the workload.", enabled: false },
      { name: "Algorithms", icon: "flow", description: "Correct and efficient problem solving.", enabled: false },
      { name: "Design Patterns", icon: "layers", description: "Proven solutions to recurring design problems.", enabled: false },
      { name: "Clean Code", icon: "code", description: "Readable, maintainable implementation.", enabled: true },
      { name: "SOLID Principles", icon: "layers", description: "Guidelines for maintainable object design.", enabled: false },
      { name: "Software Architecture", icon: "layers", description: "Structuring systems for change and scale.", enabled: false },
      { name: "System Design", icon: "flow", description: "Planning components, data and trade-offs.", enabled: false },
      { name: "Debugging", icon: "bug", description: "Diagnosing root causes methodically.", enabled: true },
      { name: "Unit Testing", icon: "check", description: "Fast checks for individual units.", enabled: false },
      { name: "Integration Testing", icon: "check", description: "Verifying connected components together.", enabled: false },
      { name: "End-to-End Testing", icon: "check", description: "Testing real user journeys in a browser.", enabled: false },
      { name: "Code Reviews", icon: "eye", description: "Careful review for correctness and clarity.", enabled: false },
      { name: "Version Control", icon: "git", description: "Disciplined branching and history.", enabled: true },
      { name: "Documentation", icon: "file", description: "Clear setup notes and decision records.", enabled: true },
      { name: "Performance Engineering", icon: "bolt", description: "Measuring and improving system speed.", enabled: true },
    ],

    design: [
      { name: "UI/UX Design", icon: "brush", description: "Interfaces designed around real user goals.", enabled: true },
      { name: "Figma", icon: "brush", description: "Collaborative interface design tool.", enabled: false },
      { name: "Wireframing", icon: "grid", description: "Low-fidelity structure before visual detail.", enabled: false },
      { name: "Prototyping", icon: "flow", description: "Testing flows before full implementation.", enabled: false },
      { name: "Design Systems", icon: "layers", description: "Reusable tokens, components and rules.", enabled: false },
      { name: "Typography", icon: "brush", description: "Type hierarchy, rhythm and readability.", enabled: false },
      { name: "Color Theory", icon: "brush", description: "Accessible, intentional colour decisions.", enabled: false },
      { name: "Responsive Layouts", icon: "browser", description: "Composition that holds up on every screen.", enabled: true },
      { name: "Microinteractions", icon: "sparkles", description: "Small feedback moments with purpose.", enabled: false },
      { name: "Motion Design", icon: "sparkles", description: "Timing and easing that guide attention.", enabled: false },
      { name: "3D Web Design", icon: "layers", description: "Spatial, WebGL-driven web experiences.", enabled: false },
      { name: "Interactive Experiences", icon: "sparkles", description: "Interfaces that respond and reward exploration.", enabled: false },
      { name: "Accessibility", icon: "eye", description: "Usable experiences for every visitor.", enabled: false },
    ],

    tools: [
      { name: "Visual Studio Code", icon: "code", description: "Primary editor and debugging environment.", enabled: true },
      { name: "WebStorm", icon: "code", description: "JetBrains JavaScript IDE.", enabled: false },
      { name: "Git", icon: "git", description: "Version control for every change.", enabled: true },
      { name: "GitHub", icon: "github", description: "Remote repositories and collaboration.", enabled: true },
      { name: "npm", icon: "boxes", description: "JavaScript package management.", enabled: true },
      { name: "pnpm", icon: "boxes", description: "Fast, disk-efficient package manager.", enabled: false },
      { name: "Yarn", icon: "boxes", description: "Alternative JavaScript package manager.", enabled: false },
      { name: "Postman", icon: "send", description: "API request testing and collections.", enabled: true },
      { name: "Chrome DevTools", icon: "browser", description: "DOM, network and performance inspection.", enabled: true },
      { name: "Figma", icon: "brush", description: "Interface design and handoff.", enabled: false },
      { name: "Terminal", icon: "terminal", description: "Daily command-line workflows.", enabled: true },
      { name: "Command Line", icon: "terminal", description: "Scripting and server-side tasks.", enabled: true },
      { name: "ESLint", icon: "check", description: "Consistent JavaScript and TypeScript quality.", enabled: false },
      { name: "Prettier", icon: "check", description: "Deterministic code formatting.", enabled: false },
      { name: "Jest", icon: "check", description: "JavaScript testing framework.", enabled: false },
      { name: "Vitest", icon: "check", description: "Fast Vite-native test runner.", enabled: false },
      { name: "Playwright", icon: "check", description: "Cross-browser end-to-end testing.", enabled: false },
      { name: "Cypress", icon: "check", description: "Browser-based end-to-end testing.", enabled: false },
    ],
  },

  /* ------------------------------ SERVICES ------------------------------ */
  /* Each service feeds the public cards and the request button, which
     opens the project brief with the service preselected. */
  services: [
    {
      slug: "corporate-websites",
      icon: "browser",
      title: "Corporate Websites",
      text: "Authoritative multi-page websites for companies that need a credible, fast and easy-to-maintain digital presence.",
      features: ["Brand-aligned multi-page structure", "Service, team and contact flows", "SEO-ready semantic markup", "Analytics-ready foundation"],
      stack: ["Next.js", "Tailwind CSS", "Node.js"],
    },
    {
      slug: "business-websites",
      icon: "browser",
      title: "Business Websites",
      text: "Focused websites for small and growing businesses — clear messaging, strong calls to action and room to grow.",
      features: ["Conversion-focused landing pages", "Service and pricing sections", "Lead capture and WhatsApp links", "Mobile-first performance"],
      stack: ["HTML5", "CSS3", "JavaScript", "Next.js"],
    },
    {
      slug: "personal-portfolios",
      icon: "user",
      title: "Personal Portfolios",
      text: "Distinct personal brands for developers, designers and professionals, built to be remembered rather than scrolled past.",
      features: ["Custom visual direction", "Case study and project layouts", "CV download and social links", "Blog-ready structure"],
      stack: ["Next.js", "Tailwind CSS", "Three.js"],
    },
    {
      slug: "ecommerce-platforms",
      icon: "cart",
      title: "E-Commerce Platforms",
      text: "Complete online stores with catalogue, cart, checkout, payments and order management in one coherent system.",
      features: ["Product and variant management", "Cart and checkout flow", "Payment gateway integration", "Order and inventory tracking"],
      stack: ["Next.js", "Node.js", "PostgreSQL", "Stripe"],
    },
    {
      slug: "full-stack-applications",
      icon: "layers",
      title: "Full Stack Applications",
      text: "End-to-end products where the interface, API and database are designed as one system instead of stitched together later.",
      features: ["Custom domain modelling", "Role-aware interfaces", "Secure API layer", "Deployment and monitoring"],
      stack: ["React", "Node.js", "PostgreSQL"],
    },
    {
      slug: "admin-dashboards",
      icon: "grid",
      title: "Admin Dashboards",
      text: "Operational dashboards that turn complex data into clear decisions and fast, safe actions for your team.",
      features: ["Live overview metrics", "CRUD workflows with validation", "Search, filters and exports", "Role-based permissions"],
      stack: ["React", "Node.js", "SQLite", "PostgreSQL"],
    },
    {
      slug: "authentication-systems",
      icon: "shield",
      title: "Authentication Systems",
      text: "Registration, login, sessions and access control designed around real user journeys and sensible security defaults.",
      features: ["Secure password hashing", "Session and token handling", "Role-based access control", "Optional multi-factor authentication"],
      stack: ["Node.js", "Express.js", "SQLite", "PostgreSQL"],
    },
    {
      slug: "backend-architectures",
      icon: "server",
      title: "Backend Architectures",
      text: "Maintainable server foundations — modules, validation, logging and clean data flow that stay understandable as you grow.",
      features: ["Layered application structure", "Input validation at boundaries", "Centralised error handling", "Audit and activity logging"],
      stack: ["Node.js", "Express.js", "PostgreSQL"],
    },
    {
      slug: "rest-apis",
      icon: "api",
      title: "REST APIs",
      text: "Documented, versioned APIs that connect your product to web, mobile and partner integrations without surprises.",
      features: ["RESTful resource design", "Authentication and rate limiting", "Validation and error contracts", "OpenAPI-style documentation"],
      stack: ["Node.js", "Express.js", "JSON", "HTTP"],
    },
    {
      slug: "database-driven-applications",
      icon: "database",
      title: "Database-Driven Applications",
      text: "Applications where data integrity, relationships and reporting are treated as first-class features.",
      features: ["Normalised schema design", "Migrations and seed data", "Query optimisation", "Backup and recovery planning"],
      stack: ["PostgreSQL", "MySQL", "MongoDB", "SQLite"],
    },
    {
      slug: "saas-platforms",
      icon: "cloud",
      title: "SaaS Platforms",
      text: "Multi-tenant products with subscriptions, user workspaces and admin controls built on a solid data model.",
      features: ["Tenant-aware data model", "Subscription and billing flows", "Usage dashboards", "Admin and support tools"],
      stack: ["Next.js", "Node.js", "PostgreSQL", "Stripe"],
    },
    {
      slug: "booking-systems",
      icon: "calendar",
      title: "Booking Systems",
      text: "Availability, reservations and notifications for clinics, studios, consultants and service businesses.",
      features: ["Availability and slot rules", "Booking management", "Email and WhatsApp confirmations", "Staff and calendar views"],
      stack: ["React", "Node.js", "PostgreSQL"],
    },
    {
      slug: "inventory-management",
      icon: "boxes",
      title: "Inventory Management Systems",
      text: "Stock, suppliers and movement history in one reliable operational tool your team can actually trust.",
      features: ["Stock levels and alerts", "Suppliers and purchase records", "Movement history", "Role-based access"],
      stack: ["React", "Node.js", "MySQL"],
    },
    {
      slug: "customer-management",
      icon: "users",
      title: "Customer Management Systems",
      text: "A clear CRM-style workspace for contacts, activity and follow-ups, shaped around your actual sales process.",
      features: ["Contact and company records", "Activity timeline", "Pipeline and status tracking", "Search and export"],
      stack: ["React", "Node.js", "PostgreSQL"],
    },
    {
      slug: "payment-integrations",
      icon: "card",
      title: "Payment Integrations",
      text: "Checkout, subscriptions and webhooks wired securely into your product with clear reconciliation.",
      features: ["Card and wallet checkout", "Subscription billing", "Webhook verification", "Reconciliation reporting"],
      stack: ["Stripe", "Node.js", "Next.js"],
    },
    {
      slug: "website-redesign",
      icon: "brush",
      title: "Website Redesign",
      text: "Modernise an outdated site into a fast, elegant experience — without losing its identity, content or search visibility.",
      features: ["Content and SEO preservation", "New design system", "Performance rebuild", "Redirect mapping"],
      stack: ["Next.js", "Tailwind CSS", "HTML5"],
    },
    {
      slug: "performance-optimization",
      icon: "bolt",
      title: "Performance Optimization",
      text: "Faster loading, lighter bundles and smoother interactions across real devices and networks.",
      features: ["Core Web Vitals audit", "Image and font optimisation", "Bundle and render tuning", "Before and after reporting"],
      stack: ["Next.js", "Chrome DevTools", "Lighthouse"],
    },
    {
      slug: "bug-fixing",
      icon: "bug",
      title: "Bug Fixing",
      text: "Systematic diagnosis and clean fixes — addressing the root cause rather than hiding the visible symptom.",
      features: ["Reproduction and diagnosis", "Root-cause fix", "Regression checks", "Clear change summary"],
      stack: ["JavaScript", "TypeScript", "Node.js"],
    },
    {
      slug: "security-improvements",
      icon: "lock",
      title: "Security Improvements",
      text: "Practical hardening: validation, headers, authentication flows, dependency review and safer defaults.",
      features: ["Authentication review", "Input and output safety", "Security headers and cookies", "Dependency and secret audit"],
      stack: ["Node.js", "OWASP", "Let's Encrypt"],
    },
    {
      slug: "custom-software",
      icon: "settings",
      title: "Custom Software Solutions",
      text: "Purpose-built internal tools shaped exactly around how your team works, instead of forcing a template.",
      features: ["Workflow discovery", "Custom data model", "Automation and integrations", "Training and documentation"],
      stack: ["React", "Node.js", "PostgreSQL"],
    },
  ],

  /* ------------------------------ PROJECTS ------------------------------ */
  /* Add real projects here or through the admin dashboard. Shape:

     {
       id: "project-slug",
       title: "Project Title",
       category: "webapp",           // see projectCategories keys
       featured: true,
       image: "assets/img/projects/project-name.jpg",
       gallery: [],
       description: "Short description shown on the card.",
       detail: "Longer story shown inside the project modal.",
       challenge: "What made it difficult.",
       outcome: "Measurable or honest qualitative result.",
       stack: ["React", "Node.js", "PostgreSQL"],
       features: ["Feature one", "Feature two"],
       liveUrl: "",
       githubUrl: "",
       createdAt: "2026-01-01",
       enabled: true
     }

     Never add placeholder or imaginary projects. */
  projects: [],

  projectCategories: [
    { key: "business", label: "Business Website" },
    { key: "ecommerce", label: "E-Commerce" },
    { key: "portfolio", label: "Portfolio" },
    { key: "webapp", label: "Web Application" },
    { key: "saas", label: "SaaS Platform" },
    { key: "admin", label: "Admin Dashboard" },
    { key: "api", label: "API Development" },
    { key: "database", label: "Database System" },
    { key: "custom", label: "Custom Software" },
    { key: "other", label: "Other" },
  ],

  projectsEmptyState: {
    title: "Case studies are on the way",
    text: "Real projects are being prepared for publication. Every case study on this site will be genuine — in the meantime, feel free to ask for a walkthrough of recent work.",
  },

  /* ------------------------------ PROCESS ------------------------------ */
  process: [
    { title: "Discovery & Requirements", text: "Understanding the goal, the audience and the constraints before writing a single line of code." },
    { title: "Planning & Architecture", text: "Mapping the system, data and user journey into a clear technical plan." },
    { title: "UI/UX Design", text: "Designing interfaces that feel effortless, elegant and unmistakably yours." },
    { title: "Frontend Engineering", text: "Building responsive, accessible interfaces with production-grade components." },
    { title: "Backend Engineering", text: "Developing the server logic, APIs and integrations that power the product." },
    { title: "Database Integration", text: "Modelling and connecting data so the application stays fast and consistent." },
    { title: "Security & Authentication", text: "Protecting accounts, data and APIs with layered, sensible safeguards." },
    { title: "Testing & Quality Assurance", text: "Checking flows, edge cases and devices until the experience is dependable." },
    { title: "Performance Optimization", text: "Tuning load speed, bundle size and rendering for real-world conditions." },
    { title: "Deployment & Maintenance", text: "Shipping to production and supporting the product beyond launch." },
  ],

  /* ------------------------------ STRENGTHS ------------------------------ */
  strengths: [
    { title: "Complete Full Stack Development", text: "One partner across interface, server and database." },
    { title: "Modern Technology Stack", text: "A deliberate, current toolset — not hype-driven." },
    { title: "Responsive Design", text: "Considered layouts from small phones to large monitors." },
    { title: "Clean, Maintainable Code", text: "Readable structures your future team can build on." },
    { title: "Secure Architecture", text: "Validation, access control and safe defaults throughout." },
    { title: "Performance-Focused", text: "Lighter payloads and smoother interactions by default." },
    { title: "Problem-Solving", text: "Diagnosing the real issue before selecting the fix." },
    { title: "Professional Communication", text: "Clear updates, honest timelines, no surprises." },
    { title: "Custom Solutions", text: "Built around your workflow instead of forced templates." },
    { title: "Attention to Detail", text: "The small refinements that separate good from premium." },
  ],

  /* ------------------------------ EXPERIENCE / EDUCATION ------------------------------ */
  /* Sections stay hidden while their arrays are empty. Add only real
     entries — never fabricated employment or qualifications. */
  experience: [],
  // { role: "", company: "", period: "", location: "", summary: "" }

  education: [],
  // { degree: "", institution: "", period: "", summary: "" }

  /* ------------------------------ CERTIFICATES ------------------------------ */
  /* Only genuine, uploaded certificates are published. Shape:
     { id, title, issuer, issueDate, credentialId, verifyUrl,
       image, file, enabled } */
  certificates: [],

  /* ------------------------------ PROJECT BRIEF FORM ------------------------------ */
  brief: {
    eyebrow: "Client intake",
    title: "Start Your Project With Muhammad Shaheer",
    intro:
      "A short, structured brief helps me understand exactly what you need. Answer what you know — you can refine the details together later.",
    steps: [
      { id: "about", label: "About you" },
      { id: "project", label: "The project" },
      { id: "needs", label: "Requirements" },
      { id: "budget", label: "Budget & design" },
      { id: "review", label: "Review" },
    ],
    projectTypes: [
      "New website",
      "New web application",
      "Redesign of an existing site",
      "Fix or improve an existing project",
      "Not sure yet",
    ],
    features: [
      "User accounts",
      "Admin dashboard",
      "Payments / checkout",
      "Email notifications",
      "File uploads",
      "Search and filters",
      "Booking / scheduling",
      "Analytics / reporting",
      "Blog or CMS",
      "Multi-language",
      "Third-party integrations",
      "Real-time updates",
    ],
    budgets: [
      "Under $500",
      "$500 – $1,500",
      "$1,500 – $4,000",
      "$4,000 – $10,000",
      "$10,000+",
      "Not sure yet",
    ],
    timelines: [
      "As soon as possible",
      "2 – 4 weeks",
      "1 – 3 months",
      "3+ months",
      "Flexible",
    ],
    consent:
      "I understand that this brief will be stored so Muhammad Shaheer can review and respond to this enquiry.",
  },

  /* ------------------------------ CONTACT ------------------------------ */
  contact: {
    headline: "Have an Idea? Let's Build Something Extraordinary.",
    text: "Tell me about your project — goals, timeline and what success looks like. I reply to every serious enquiry.",
    categories: [
      "Business Website",
      "E-Commerce",
      "Portfolio",
      "Web Application",
      "SaaS Platform",
      "Admin Dashboard",
      "API Development",
      "Database System",
      "Custom Software",
      "Other",
    ],
  },

  /* ------------------------------ SEO ------------------------------ */
  seo: {
    title: "Muhammad Shaheer — Full Stack Web Developer",
    description:
      "Muhammad Shaheer is a Full Stack Web Developer from Pakistan building modern, responsive, scalable and secure websites and web applications with React, Next.js, Node.js and modern databases.",
    keywords: [
      "Muhammad Shaheer",
      "Full Stack Web Developer",
      "Web Developer Pakistan",
      "React Developer",
      "Next.js Developer",
      "Backend Developer",
      "Frontend Developer",
      "Custom Web Application Developer",
    ],
    ogImage: "assets/img/hero-v3.jpg",
  },
};

/* Browser + Node compatibility: the backend seeds SQLite from this file. */
if (typeof window !== "undefined") window.SITE_CONFIG = SITE_CONFIG;
if (typeof module !== "undefined" && module.exports) module.exports = SITE_CONFIG;
