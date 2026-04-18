from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0004_knowledgedocument_cancelled_status'),
    ]

    operations = [
        migrations.AddField(
            model_name='project',
            name='show_citations',
            field=models.BooleanField(default=True),
        ),
    ]
