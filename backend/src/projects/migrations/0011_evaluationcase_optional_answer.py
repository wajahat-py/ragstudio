"""
Migration 0011 — make EvaluationCase.expected_answer optional (blank=True).

This is a metadata-only change (no DDL) since SQLite / PostgreSQL both allow
empty strings in a TEXT column regardless of Django's blank= flag.
"""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0010_tokens_and_evaluation'),
    ]

    operations = [
        migrations.AlterField(
            model_name='evaluationcase',
            name='expected_answer',
            field=models.TextField(blank=True),
        ),
    ]
