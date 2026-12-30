import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SendLog } from '../../models/price-list-file.model';
import { shortDate } from '../../utils/price-update-calc';

/** Bitácora de descargas y correos de las listas. */
@Component({
  selector: 'app-send-log',
  templateUrl: './send-log.component.html',
  styleUrl: './send-log.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SendLogComponent {
  readonly logs = input<SendLog[]>([]);
  readonly loading = input(false);

  when(value: string): string {
    const time = /(\d{2}):(\d{2})/.exec(value.slice(10));
    return `${shortDate(value)}${time ? ` ${time[1]}:${time[2]}` : ''}`;
  }

  formatsText(value: string): string {
    return value
      .split(',')
      .map((format) => (format === 'pdf' ? 'PDF' : format === 'xlsx' ? 'Excel' : format))
      .join(' + ');
  }
}
