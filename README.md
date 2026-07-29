# RAG Studio

> AI-powered document intelligence platform for building smart knowledge bases and chat assistants

RAG Studio is a full-stack platform that lets you upload documents, create intelligent search systems, and build AI assistants that actually understand your content. Built with retrieval-augmented generation (RAG) so your AI assistant has real context from your documents.

## What it does

- **Document Ingestion**: Upload PDFs, docs, text files – automatically processed and chunked for optimal retrieval
- **Vector Search**: Powered by ChromaDB for fast semantic search across your knowledge base
- **AI Chat Interface**: Query your documents with natural language and get accurate, context-aware responses
- **Team Collaboration**: Multi-tenant workspace support with role-based access (Owner, Admin, Member)
- **Billing & Credits**: Stripe integration for subscription management and usage-based credits
- **Real-time Updates**: WebSocket support for live document processing status

## Tech Stack

### Backend
- **Django** + Django REST Framework
- **Celery** + Redis for async task processing
- **ChromaDB** for vector embeddings and similarity search
- **PostgreSQL** for persistent data storage
- **Stripe** for payments/billing

### Frontend
- **Next.js 16** with React 19
- **NextAuth.js** for authentication
- **Tailwind CSS** for styling
- **Framer Motion** for smooth animations

### Infrastructure
- **Docker Compose** for easy local development and deployment
- **Nginx** reverse proxy (production)

## Quick Start

```bash
# Clone the repo
git clone https://github.com/wajahat-py/ragstudio.git
cd ragstudio

# Copy env files
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local

# Start everything with Docker
docker-compose up -d

# Access the app
# Frontend: http://localhost:3001
# Backend API: http://localhost:8001
```

For detailed setup instructions, see the [Setup Guide](#detailed-setup) below.

## Features Walkthrough

### 1. Authentication
- Email/password registration with verification
- Secure session management via NextAuth
- Password reset flow

### 2. Workspace Management
- Create multiple workspaces/orgs
- Invite team members with role assignments
- Switch between workspaces easily

### 3. Projects
- Each project is a separate knowledge base
- Upload documents per project
- Project-specific chat sessions
- Delete projects when done

### 4. Billing
- Stripe subscription plans
- Credit-based usage model
- Usage tracking and limits

## Project Structure

```
ragstudio/
├── backend/
│   ├── src/
│   │   ├── config/          # Django settings, Celery config
│   │   ├── users/           # User models, auth, team management
│   │   ├── projects/        # Project CRUD, document handling
│   │   ├── billing/         # Stripe integration, credit system
│   │   └── chat/            # RAG chat endpoints
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/             # Next.js app router pages
│   │   ├── components/      # Reusable UI components
│   │   ├── lib/             # Utilities, API client
│   │   └── services/        # API service layer
│   ├── Dockerfile
│   └── package.json
└── docker-compose.yml
```

## Detailed Setup

### Prerequisites
- Docker and Docker Compose
- Stripe account (for billing) – or skip for local testing
- OpenAI API key (for embeddings)

### Environment Variables

**Backend (`backend/.env`)**:
```env
DEBUG=True
SECRET_KEY=your-secret-key
DATABASE_URL=postgresql://user:pass@db:5432/ragstudio
REDIS_URL=redis://redis:6379
STRIPE_API_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
OPENAI_API_KEY=sk-...
```

**Frontend (`frontend/.env.local`)**:
```env
NEXTAUTH_URL=http://localhost:3001
NEXTAUTH_SECRET=your-secret
NEXT_PUBLIC_BACKEND_URL=http://localhost:8001
```

### Running in Development

```bash
# Backend only
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver

# Frontend only
cd frontend
npm install
npm run dev
```

## Roadmap

Things I'm planning to add:
- [ ] Support for more document types (Word, Excel, PPT)
- [ ] Multi-modal AI (image analysis in docs)
- [ ] Custom embedding model options
- [ ] Export chat conversations
- [ ] API access for programmatic document uploads
- [ ] Advanced search filters (date range, tags)

## Contributing

Feel free to open issues or PRs. This is an active project and I'm always looking to improve it.

## License

MIT – feel free to use this for your own projects or as a starting point.

---

Built with ❤️ for teams that need smarter document handling
