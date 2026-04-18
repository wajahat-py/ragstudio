import uuid

from django.db import migrations, models


def populate_public_tokens(apps, schema_editor):
    Project = apps.get_model('projects', 'Project')
    for project in Project.objects.filter(public_token__isnull=True):
        project.public_token = uuid.uuid4()
        project.save(update_fields=['public_token'])


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0005_project_show_citations'),
    ]

    operations = [
        # Step 1: add the column as nullable (avoids the SQLite unique-default clash)
        migrations.AddField(
            model_name='project',
            name='public_token',
            field=models.UUIDField(null=True, blank=True, unique=False),
        ),
        # Step 2: fill in unique UUIDs for all existing rows
        migrations.RunPython(populate_public_tokens, migrations.RunPython.noop),
        # Step 3: enforce unique + not-null now that every row has a value
        migrations.AlterField(
            model_name='project',
            name='public_token',
            field=models.UUIDField(default=uuid.uuid4, unique=True, editable=False, db_index=True),
        ),
    ]
