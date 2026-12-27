// Single source of truth for the 3D world + terminal.
// Every fact here comes from the CV or the public GitHub repos.

export const profile = {
  name: 'Sleeman Eketeh',
  handle: 'sleeman',
  title: 'Junior Cloud Engineer at Genpact',
  focus: 'Azure SQL · AI Agents · DevOps',
  location: 'Haifa, Israel',
  timezone: 'Asia/Jerusalem',
  email: 'eketehsleeman1@gmail.com',
  github: 'https://github.com/Sleeman01',
  linkedin: 'https://www.linkedin.com/in/sleeman-eketeh/',
  cv: 'assets/Sleeman_Eketeh_CV.pdf',
  summary:
    'Junior Cloud Engineer at Genpact and B.Sc. Information Systems graduate (GPA 87). I manage Azure SQL Managed Instances ' +
    'and build AI agents, and I deploy and operate containerized, AI-powered applications on AWS: Kubernetes, Terraform, Docker, GitHub Actions CI/CD, ' +
    'ArgoCD GitOps and Prometheus/Grafana observability, with backend services in Python (FastAPI) and Java (Spring Boot).',
  languages: ['Hebrew (fluent)', 'Arabic (native)', 'English (fluent)'],
};

export const projects = [
  {
    id: 'testscope',
    name: 'TestScope AI',
    kind: 'AI test-coverage agent',
    tier: 'flagship',
    repo: 'https://github.com/Sleeman01/testscope-ai',
    tagline: 'Reads a GitHub issue, reads your pytest suite, tells you what is not tested.',
    description:
      'Given a repo and an issue number, a LangGraph agent extracts the acceptance criteria, analyzes existing ' +
      'pytest tests through custom and GitHub MCP servers, and produces a coverage matrix with missing-test ' +
      'recommendations — optionally filing a GitHub issue for the gaps after user approval.',
    stack: ['Python', 'LangGraph', 'MCP', 'FastAPI', 'React', 'AWS SQS', 'Kubernetes', 'Terraform', 'GitHub Actions', 'Prometheus', 'Grafana', 'Loki'],
    arch: {
      nodes: [
        { id: 'ui', label: 'React UI', role: 'edge' },
        { id: 'api', label: 'FastAPI', role: 'svc' },
        { id: 'sqs', label: 'SQS queue', role: 'data' },
        { id: 'worker', label: 'LangGraph agent', role: 'ai' },
        { id: 'mcp', label: 'mcp-test-analysis', role: 'ai' },
        { id: 'gh', label: 'GitHub MCP', role: 'ai' },
        { id: 'obs', label: 'Prometheus · Grafana · Loki', role: 'obs' },
      ],
      edges: [['ui', 'api'], ['api', 'sqs'], ['sqs', 'worker'], ['worker', 'mcp'], ['worker', 'gh']],
    },
  },
  {
    id: 'polyai',
    name: 'PolyAI Vision Agent',
    kind: 'AI image-editing platform',
    tier: 'flagship',
    repo: 'https://github.com/Sleeman01/PolyAiFursa',
    tagline: '"Blur the second dog." — image editing through natural-language chat.',
    description:
      'Four microservices: a Next.js chat UI, a FastAPI + LangChain ReAct agent, a YOLO object-detection service ' +
      'and an MCP server exposing image tools (rotate, flip, blur, resize, crop, noise). Two deployment paths: ' +
      'Docker Compose on EC2, and a self-managed Kubernetes cluster with GitOps delivery via ArgoCD.',
    stack: ['Python', 'FastAPI', 'LangChain', 'YOLO', 'MCP', 'Next.js', 'Docker', 'Kubernetes', 'ArgoCD', 'Terraform', 'Prometheus', 'Grafana', 'Fluent Bit', 'S3'],
    arch: {
      nodes: [
        { id: 'fe', label: 'Next.js chat', role: 'edge' },
        { id: 'agent', label: 'ReAct agent', role: 'ai' },
        { id: 'yolo', label: 'YOLO detect', role: 'ai' },
        { id: 'img', label: 'img-proc MCP', role: 'svc' },
        { id: 's3', label: 'S3', role: 'data' },
        { id: 'obs', label: 'Prometheus · Grafana', role: 'obs' },
      ],
      edges: [['fe', 'agent'], ['agent', 'yolo'], ['agent', 'img'], ['yolo', 's3']],
    },
  },
  {
    id: 'issueflow',
    name: 'IssueFlow',
    kind: 'Ticket-management backend',
    tier: 'build',
    repo: 'https://github.com/Sleeman01/issueflow-tdp2026',
    tagline: 'A production-shaped REST backend for projects, tickets and comments.',
    description:
      'Java 21 + Spring Boot API with JWT security, PostgreSQL via JPA/Hibernate, optimistic locking, soft delete, ' +
      'audit logging, @mentions, attachments, CSV import/export, least-loaded auto-assignment and scheduled escalation of overdue tickets.',
    stack: ['Java 21', 'Spring Boot', 'Spring Security', 'JWT', 'PostgreSQL', 'JPA / Hibernate', 'Docker Compose', 'Maven'],
    arch: {
      nodes: [
        { id: 'client', label: 'REST client', role: 'edge' },
        { id: 'sec', label: 'JWT filter', role: 'svc' },
        { id: 'api', label: 'Spring Boot', role: 'svc' },
        { id: 'jobs', label: 'Escalation cron', role: 'ai' },
        { id: 'db', label: 'PostgreSQL', role: 'data' },
      ],
      edges: [['client', 'sec'], ['sec', 'api'], ['api', 'db'], ['jobs', 'db']],
    },
  },
  {
    id: 'resume',
    name: 'AI Resume Analyzer',
    kind: 'LLM web app',
    tier: 'build',
    repo: 'https://github.com/Sleeman01/resume-ai-analyzer',
    tagline: 'Drop a PDF résumé, get a score, an ATS check and concrete fixes.',
    description:
      'React + Vite front end and an Express back end that extracts PDF text and asks an OpenAI model for an overall ' +
      'score, ATS compatibility, section-by-section feedback, keyword analysis and actionable tips.',
    stack: ['React', 'Vite', 'Tailwind', 'Node.js', 'Express', 'OpenAI API', 'pdf-parse'],
    arch: {
      nodes: [
        { id: 'ui', label: 'React upload', role: 'edge' },
        { id: 'api', label: 'Express', role: 'svc' },
        { id: 'pdf', label: 'pdf-parse', role: 'data' },
        { id: 'llm', label: 'OpenAI', role: 'ai' },
      ],
      edges: [['ui', 'api'], ['api', 'pdf'], ['api', 'llm']],
    },
  },
  {
    id: 'mytalk',
    name: 'MyTalk',
    kind: 'Real-time chat',
    tier: 'satellite',
    repo: 'https://github.com/Sleeman01/MyTalkApp',
    tagline: 'WebSocket chat rooms with typing indicators and live presence.',
    description: 'React + Socket.io chat with multiple rooms, custom rooms, typing indicators, online users and message history.',
    stack: ['React', 'Socket.io', 'Node.js', 'Express', 'Tailwind'],
  },
  {
    id: 'quizzy',
    name: 'Flashcard Quizzy',
    kind: 'Full-stack study app',
    tier: 'satellite',
    repo: 'https://github.com/Sleeman01/flashcardQuizzy',
    tagline: 'Accounts, decks, study mode and quiz exams.',
    description: 'React front end, Express API with JWT + bcrypt auth, SQLite persistence for decks and cards.',
    stack: ['React', 'Express', 'SQLite', 'JWT', 'bcrypt'],
  },
  {
    id: 'todo',
    name: 'Get It Done',
    kind: 'Full-stack todo',
    tier: 'satellite',
    repo: 'https://github.com/Sleeman01/fullstack-todo',
    tagline: 'React + Express todo app, packaged for Android with Capacitor.',
    description: 'Create, edit, filter and complete tasks; Express REST API with file persistence; Capacitor Android build.',
    stack: ['React', 'Vite', 'Express', 'Capacitor'],
  },
];

export const skills = [
  { id: 'cloud', label: 'Cloud · Azure & AWS', color: 'mint', items: ['Azure SQL MI', 'SQL Server', 'EC2', 'VPC', 'IAM', 'S3', 'SQS', 'DynamoDB', 'Lambda', 'Auto Scaling', 'Elastic IP'] },
  { id: 'devops', label: 'DevOps & IaC', color: 'mint', items: ['Docker', 'Kubernetes', 'Helm', 'ArgoCD', 'Terraform', 'Ansible', 'GitHub Actions', 'Jenkins', 'Nginx Ingress'] },
  { id: 'obs', label: 'Observability', color: 'amber', items: ['Prometheus', 'Grafana', 'Loki', 'Fluent Bit', 'Elasticsearch', 'Kibana'] },
  { id: 'ai', label: 'AI & LLMOps', color: 'violet', items: ['LLM Agents', 'LangGraph', 'LangChain', 'MCP', 'RAG', 'Prompt Eng.', 'Claude API', 'OpenAI API', 'YOLO'] },
  { id: 'code', label: 'Code', color: 'violet', items: ['Python', 'Java', 'C', 'SQL', 'JavaScript', 'Bash', 'FastAPI', 'Spring Boot', 'React', 'Node.js', 'Express'] },
  { id: 'systems', label: 'Data & Systems', color: 'amber', items: ['PostgreSQL', 'SQLite', 'DynamoDB', 'Linux', 'TCP/IP', 'DNS', 'Load Balancers', 'SSH Bastions', 'Git'] },
];

export const timeline = [
  { when: '2020 — 2026', what: 'Psychometric Exam Lecturer', where: 'Infinity', note: 'Entrance-exam prep lectures for diverse student groups.' },
  { when: '2023 — 2026', what: 'B.Sc. Information Systems · GPA 87', where: 'University of Haifa', note: 'Networking 97 · Databases/SQL 94 · Data Structures & Algorithms 92 · OOP Java 90.' },
  { when: '2025 — 2026', what: 'Computer Teacher', where: 'Catholic School', note: 'Hands-on Word and Excel lessons.' },
  { when: '2025 — 2026', what: 'Mentor', where: 'Alpha Omega Academy · University of Haifa', note: 'Taught high-schoolers C; supported first-year students.' },
  { when: '2026', what: 'DevOps & AI-Ops Engineering Bootcamp', where: 'Fursa NGO · 320 h', note: 'Linux, networking, AWS, CI/CD, Docker, Kubernetes, Terraform, monitoring, model serving, RAG, agents.' },
  { when: '2026 — now', what: 'Junior Cloud Engineer', where: 'Genpact', note: 'Azure SQL Managed Instances, Grafana alerting, and AI agents for cloud and database operations.' },
];

export const certs = [
  { name: 'AWS re/Start Graduate (Cloud Computing)', issuer: 'Amazon', url: 'https://www.credly.com/badges/7838017c-517b-4a36-b10b-4aef34a69b2b/public_url' },
  { name: 'Python for Data Science and AI', issuer: 'IBM', url: 'https://www.credly.com/badges/2288fe7e-c45f-4828-85e5-bc27a9daf101' },
];
