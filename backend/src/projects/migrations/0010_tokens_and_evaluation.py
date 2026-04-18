"""
Migration 0010 — token tracking + evaluation system

New fields:
  QueryLog.input_tokens  (int, nullable)
  QueryLog.output_tokens (int, nullable)

New models:
  EvaluationSet, EvaluationCase, EvaluationRun, EvaluationCaseResult
"""

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0009_add_feedback_querylog_promptversion'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # ── Token tracking on QueryLog ────────────────────────────────────────
        migrations.AddField(
            model_name='querylog',
            name='input_tokens',
            field=models.IntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='querylog',
            name='output_tokens',
            field=models.IntegerField(blank=True, null=True),
        ),

        # ── EvaluationSet ─────────────────────────────────────────────────────
        migrations.CreateModel(
            name='EvaluationSet',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=200)),
                ('description', models.TextField(blank=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('created_by', models.ForeignKey(
                    blank=True, null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    to=settings.AUTH_USER_MODEL,
                )),
                ('project', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='eval_sets',
                    to='projects.project',
                )),
            ],
            options={'ordering': ['-created_at']},
        ),

        # ── EvaluationCase ────────────────────────────────────────────────────
        migrations.CreateModel(
            name='EvaluationCase',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('question', models.TextField()),
                ('expected_answer', models.TextField()),
                ('expected_sources', models.JSONField(blank=True, default=list)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('evaluation_set', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='cases',
                    to='projects.evaluationset',
                )),
            ],
            options={'ordering': ['created_at']},
        ),

        # ── EvaluationRun ─────────────────────────────────────────────────────
        migrations.CreateModel(
            name='EvaluationRun',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('status', models.CharField(
                    choices=[('pending','Pending'),('running','Running'),('completed','Completed'),('failed','Failed')],
                    default='pending',
                    max_length=20,
                )),
                ('started_at', models.DateTimeField(auto_now_add=True)),
                ('completed_at', models.DateTimeField(blank=True, null=True)),
                ('total_cases', models.IntegerField(default=0)),
                ('retrieval_score', models.FloatField(blank=True, null=True)),
                ('answer_score', models.FloatField(blank=True, null=True)),
                ('error_message', models.TextField(blank=True)),
                ('evaluation_set', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='runs',
                    to='projects.evaluationset',
                )),
                ('run_by', models.ForeignKey(
                    blank=True, null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    to=settings.AUTH_USER_MODEL,
                )),
            ],
            options={'ordering': ['-started_at']},
        ),

        # ── EvaluationCaseResult ──────────────────────────────────────────────
        migrations.CreateModel(
            name='EvaluationCaseResult',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('actual_answer', models.TextField()),
                ('retrieved_sources', models.JSONField(default=list)),
                ('retrieval_hit', models.BooleanField()),
                ('answer_similarity', models.FloatField(blank=True, null=True)),
                ('latency_ms', models.IntegerField(blank=True, null=True)),
                ('case', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='results',
                    to='projects.evaluationcase',
                )),
                ('run', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='results',
                    to='projects.evaluationrun',
                )),
            ],
            options={'ordering': ['case__created_at']},
        ),
    ]
