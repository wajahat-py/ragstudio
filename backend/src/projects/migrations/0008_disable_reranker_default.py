"""
Hotfix: set reranker_enabled=False for all existing projects.

Migration 0007 added reranker_enabled with default=True, which caused every
chat request to block while attempting to download the BAAI/bge-reranker-base
model from HuggingFace (~280 MB).  The model is now loaded in a background
thread at startup (non-blocking), so re-ranking is safe to enable per-project
once the model is ready.  This migration resets the flag to False so existing
projects are unaffected until the user explicitly opts in.
"""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0007_group1_rag_quality'),
    ]

    operations = [
        # Reset all existing rows — the field was only added in 0007 so no
        # production traffic could depend on its previous value of True.
        migrations.RunSQL(
            sql="UPDATE projects_project SET reranker_enabled = 0",
            reverse_sql="UPDATE projects_project SET reranker_enabled = 1",
        ),
        # Correct the column default for future INSERT statements.
        migrations.AlterField(
            model_name='project',
            name='reranker_enabled',
            field=models.BooleanField(
                default=False,
                help_text='Re-rank retrieved chunks with a cross-encoder before passing to the LLM.',
            ),
        ),
    ]
