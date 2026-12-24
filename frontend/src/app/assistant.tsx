import { FormEvent, useState } from "react";
import { Api, Notice, message } from "./operations";
import { Icon } from "./ui";
type Answer = { answer: string; sources: string[]; mode?: string; warning?: string };

export function Assistant({ api, setNotice }: { api: Api; setNotice: (notice: Notice) => void }) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [ingesting, setIngesting] = useState(false);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAsking(true);
    setNotice(null);
    setAnswer(null);
    try {
      setAnswer(
        await api<Answer>("/ai/query", {
          method: "POST",
          body: JSON.stringify({ query: question.trim(), collection: "operations" }),
        }),
      );
    } catch (error) {
      setNotice({ message: message(error), error: true });
    } finally {
      setAsking(false);
    }
  }
  async function ingest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIngesting(true);
    setNotice(null);
    const element = event.currentTarget,
      form = new FormData(element);
    try {
      await api("/ai/documents", {
        method: "POST",
        body: JSON.stringify({
          collection: "operations",
          documents: [
            {
              id: crypto.randomUUID(),
              text: String(form.get("text")).trim(),
              source: String(form.get("source")).trim(),
            },
          ],
        }),
      });
      element.reset();
      setNotice({ message: "Document added to the operations knowledge base." });
    } catch (error) {
      setNotice({ message: message(error), error: true });
    } finally {
      setIngesting(false);
    }
  }
  return (
    <div className="assistant-grid">
      <section className="panel query-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">OPERATIONS KNOWLEDGE</span>
            <h2>What would you like to know?</h2>
          </div>
          <Icon name="spark" size={25} />
        </div>
        <p className="panel-description">
          Ask about documents you have added to your operations knowledge base. Answers reference the
          retrieved sources.
        </p>
        <form onSubmit={ask}>
          <label htmlFor="question">Your question</label>
          <textarea
            id="question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            required
            minLength={2}
            maxLength={4000}
            rows={4}
            placeholder="What is our procedure for handling low stock?"
          />
          <div className="query-actions">
            <span>Collection: operations</span>
            <button className="button primary" disabled={asking || !question.trim()}>
              {asking ? "Finding an answer…" : "Ask assistant"}
              <Icon name="arrow" size={17} />
            </button>
          </div>
        </form>
        {asking && (
          <div className="answer-placeholder" role="status">
            Searching your operational documents…
          </div>
        )}
        {answer && (
          <article className="answer">
            <div className="answer-heading">
              <span className="assistant-symbol">
                <Icon name="spark" size={18} />
              </span>
              <strong>CORE assistant</strong>
              {answer.mode && <span className="pill">{answer.mode.replaceAll("_", " ")}</span>}
            </div>
            <p>{answer.answer}</p>
            {answer.warning && <p className="answer-warning">{answer.warning}</p>}
            {answer.sources.length > 0 && (
              <div className="sources">
                <strong>Sources</strong>
                <ul>
                  {answer.sources.map((source, index) => (
                    <li key={`${source}-${index}`}>{source}</li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        )}
        {!answer && !asking && (
          <div className="knowledge-hint">
            <Icon name="spark" size={29} />
            <h3>Useful answers start with your knowledge.</h3>
            <p>Add a policy, supplier note, or operating procedure, then ask a question about it.</p>
          </div>
        )}
      </section>
      <section className="panel document-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">KNOWLEDGE BASE</span>
            <h2>Add a document</h2>
          </div>
          <Icon name="plus" />
        </div>
        <p className="panel-description">
          Paste reference material to make it available for retrieval. Each submission adds a new
          document.
        </p>
        <form onSubmit={ingest}>
          <label>
            Source name
            <input
              name="source"
              required
              maxLength={200}
              placeholder="e.g. Warehouse restocking procedure"
            />
          </label>
          <label>
            Document text
            <textarea
              name="text"
              required
              minLength={10}
              maxLength={20000}
              rows={10}
              placeholder="Paste the document content here…"
            />
          </label>
          <button className="button secondary" disabled={ingesting}>
            {ingesting ? "Adding document…" : "Add to knowledge base"}
            <Icon name="plus" size={17} />
          </button>
        </form>
        <div className="document-note">
          <Icon name="box" size={17} />
          <p>
            The assistant uses saved documents. Live inventory and order records are not automatically
            added.
          </p>
        </div>
      </section>
    </div>
  );
}
