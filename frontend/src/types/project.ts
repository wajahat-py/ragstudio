// ── Project ───────────────────────────────────────────────────────────────────

export type ModelChoice = 'gpt-4o-mini' | 'gpt-4o' | 'gpt-4-turbo';
export type ChunkingStrategy = 'sentence' | 'recursive' | 'sentence_window' | 'parent_document';

export interface Project {
    id: number;
    name: string;
    description: string;
    system_prompt: string;
    model: ModelChoice;
    temperature: number;
    similarity_top_k: number;
    show_citations: boolean;
    chunking_strategy: ChunkingStrategy;
    hybrid_search_enabled: boolean;
    reranker_enabled: boolean;
    use_hyde: boolean;
    use_multi_query: boolean;
    public_token: string;
    document_count: number;
    ready_document_count: number;
    session_count: number;
    created_by_name: string | null;
    created_at: string;
    updated_at: string;
}

export interface ProjectForm {
    name: string;
    description: string;
    system_prompt: string;
    model: ModelChoice;
    temperature: number;
    similarity_top_k: number;
    show_citations: boolean;
    chunking_strategy: ChunkingStrategy;
    hybrid_search_enabled: boolean;
    reranker_enabled: boolean;
    use_hyde: boolean;
    use_multi_query: boolean;
}

// ── Knowledge Documents ───────────────────────────────────────────────────────

export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed' | 'cancelled';

export interface KnowledgeDocument {
    id: number;
    original_name: string;
    file_type: string;
    file_size: number;
    status: DocumentStatus;
    error_message: string;
    chunk_count: number;
    uploaded_by_name: string | null;
    created_at: string;
    processed_at: string | null;
}

// ── Evaluation ────────────────────────────────────────────────────────────────

export interface EvaluationCase {
    id: number;
    question: string;
    expected_answer: string;
    expected_sources: string[];
    created_at: string;
}

export type EvalRunStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface EvaluationRunListItem {
    id: number;
    status: EvalRunStatus;
    started_at: string;
    completed_at: string | null;
    total_cases: number;
    retrieval_score: number | null;
    answer_score: number | null;
    error_message: string;
}

export interface EvaluationCaseResult {
    id: number;
    question: string;
    expected_answer: string;
    expected_sources: string[];
    actual_answer: string;
    retrieved_sources: Array<{ doc_id: string; doc_name: string }>;
    retrieval_hit: boolean;
    answer_similarity: number | null;
    latency_ms: number | null;
}

export interface EvaluationRun extends EvaluationRunListItem {
    results: EvaluationCaseResult[];
}

export interface EvaluationSetListItem {
    id: number;
    name: string;
    description: string;
    case_count: number;
    last_run: {
        id: number;
        started_at: string;
        retrieval_score: number | null;
        answer_score: number | null;
    } | null;
    created_by_name: string | null;
    created_at: string;
    updated_at: string;
}

// ── Chat ──────────────────────────────────────────────────────────────────────

export interface ChatSource {
    doc_id: string;
    doc_name: string;
}

export interface ChatSession {
    id: number;
    title: string;
    message_count: number;
    created_at: string;
    updated_at: string;
}

export type MessageRole = 'user' | 'assistant';

export interface DebugChunk {
    doc_name: string;
    score: number;
    text: string;
}

export interface ContextualizedQuery {
    original: string;
    rewritten: string;
}

export interface DebugData {
    contextualized_query?: ContextualizedQuery;
    query_variants?: string[];
    retrieved_chunks?: DebugChunk[];
    reranked_chunks?: DebugChunk[];
}

export interface ChatMessage {
    id: number;
    role: MessageRole;
    content: string;
    sources: ChatSource[];
    // API-returned fields
    context_quality?: 'high' | 'low' | 'none' | null;
    feedback_rating?: 'up' | 'down' | null;
    created_at: string;
    // Client-only fields (not from API)
    isStreaming?: boolean;
    thinkingStage?: 'retrieving' | 'generating' | null;
    messageId?: number;
    contextQuality?: 'high' | 'low' | 'none';
    feedback?: 'up' | 'down' | null;
    debugData?: DebugData;
}
