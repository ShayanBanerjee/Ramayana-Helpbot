import os
import glob
from dotenv import load_dotenv

from src.corpus import EXCLUDED_SOURCES
from src.helper import download_embeddings_model
from src.vectorstore import get_chroma_vectorstore
from src.ingestion import ingest_pdfs_into_vectorstore

load_dotenv()

def main():
    pdf_dir = os.getenv("PDF_DIR", "./data")
    pdf_paths = glob.glob(os.path.join(pdf_dir, "*.pdf"))
    if not pdf_paths:
        raise SystemExit(f"No PDFs found in {pdf_dir}. Add PDFs there or set PDF_DIR.")

    for path in [p for p in pdf_paths if os.path.basename(p) in EXCLUDED_SOURCES]:
        print(f"Skipping {os.path.basename(path)}: {EXCLUDED_SOURCES[os.path.basename(path)]}")
        pdf_paths.remove(path)

    embedding = download_embeddings_model(os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2"))
    vectorstore = get_chroma_vectorstore(embedding)

    # add_documents() appends, so re-running this used to index every book a second time
    # (Griffith's Ramayana was, crowding out other results). Only new files are ingested; to
    # rebuild from scratch, point CHROMA_DIR at a fresh directory.
    pdf_paths = [
        p for p in pdf_paths
        if not vectorstore.get(where={"source_file": os.path.basename(p)}, limit=1)["ids"]
    ]
    if not pdf_paths:
        print("Everything in the PDF directory is already indexed.")
        return
    print("Indexing: " + ", ".join(sorted(os.path.basename(p) for p in pdf_paths)))

    doc_count, chunk_count = ingest_pdfs_into_vectorstore(pdf_paths, vectorstore)

    print(f"✅ Loaded {doc_count} pages and indexed {chunk_count} chunks into Chroma.")
    print("You can now run the backend server: python app.py")

if __name__ == "__main__":
    main()
