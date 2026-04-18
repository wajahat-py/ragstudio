from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0003_rag_overhaul'),
    ]

    operations = [
        migrations.AlterField(
            model_name='knowledgedocument',
            name='status',
            field=models.CharField(
                choices=[
                    ('pending',    'Pending'),
                    ('processing', 'Processing'),
                    ('ready',      'Ready'),
                    ('failed',     'Failed'),
                    ('cancelled',  'Cancelled'),
                ],
                db_index=True,
                default='pending',
                max_length=20,
            ),
        ),
    ]
