import type { Lang, Table, TParams } from '@hvac/engine'

// Flat dotted keys. Values are plain strings, or functions for templates with
// substitutions. Room and part names are ordinary values here so they can be
// reworded later without touching code.
//
// The joint is called a "takeoff" rather than a "clamp": what the model has at
// the register is a takeoff plate, not a band clamp, and pointing the player at
// a part that is not in the scene would send them hunting for it.
export const dict: Record<Lang, Table> = {
  en: {
    'state.brief.hint':
      'The client says one bedroom never gets comfortable, while the rest of the house is fine. Start in the room that works — you need a reading you can trust.',
    'state.brief.btn': 'Start in bedroom 1',
    'state.measure.btn': 'Measure',
    'state.measure_ref.hint':
      'Measure the airflow at the bedroom 1 register — that is your reference.',
    'state.goto_bedroom2.hint': 'Normal. Now cross to bedroom 2 and measure the register there.',
    'state.measure_bedroom2.hint': 'Measure the airflow at the bedroom 2 register.',
    'state.goto_attic.hint':
      'Half of what bedroom 1 gets. Both rooms are fed from the same plenum, so the air is being lost on the way. Go up into the attic.',
    'state.find_disconnect.hint':
      'Follow the branch that runs to bedroom 2, and take a closer look at where it lands.',
    'state.reconnect.hint':
      'The duct has come off its takeoff and is dumping conditioned air into the attic. Push it back on and secure it.',
    'state.remeasure.hint': 'Back to bedroom 2 — measure the register again.',
    'state.back_to_attic.hint':
      'Better, and still short of the norm. The duct is on its takeoff now, so whatever is left is somewhere else along that branch. Back up into the attic.',
    'state.find_pinch.hint':
      'Work along the branch from the takeoff to the other end, and look at where it leaves the plenum.',
    'state.free_pinch.hint':
      'The plenum has settled onto its own collar and crushed the duct flat against it. Work the duct free so it opens back up.',
    'state.final_check.hint': 'Now measure the bedroom 2 register one more time.',
    'state.complete.hint':
      'Two faults on one branch, and the room only came right when both were gone. That is what the second reading was for.',
    'hud.continue': 'Continue',
    'hud.airflow': (p: TParams) => `${p.value} m/s`,
    'hud.norm': (p: TParams) => `Normal: ${p.min}–${p.max}`,
    'anem.unit': 'm/s',
    'label.bedroom1': 'Bedroom 1',
    'label.bedroom2': 'Bedroom 2',
    'label.flex': 'Branch duct',
    'label.plenum': 'Plenum',
    'ui.docTitle': 'Disconnected Flex Duct Simulation',
    'overlay.title': 'Level complete!',
    'overlay.sub': 'You cleared both faults on the branch and proved it at the register',
    'overlay.rating': 'Perfect!',
    'overlay.points': '+100 points',
    'overlay.progress': 'Airflow restored to 2.5 m/s',
    'overlay.replay': 'Restart',
    'overlay.menu': 'Main menu',
    'overlay.next': 'Next level',
    'camera.bedroom1': 'Bedroom 1',
    'camera.bedroom2': 'Bedroom 2',
    'camera.attic': 'Attic',
    'camera.attic_closeup': 'The joint',
    'camera.attic_plenum': 'The plenum',
    'level.title': 'Disconnected Flex Duct',
    'level.desc': 'One bedroom never gets comfortable while the rest of the house is fine.',
    'ui.level': 'LEVEL',
    'ui.tasks': 'TASKS',
    'ui.hint': 'HINT',
    'task.measure': 'Measure both registers',
    'task.reconnect': 'Reconnect the branch duct',
    'task.free_pinch': 'Free the crushed duct',
    'task.remeasure': 'Re-check the airflow',
    'ui.inspect': 'Inspect',
    'ui.back_to_camera': 'Back to camera (Esc)',
    'tool.inventory': 'Inventory',
    'tool.suggested': 'SUGGESTED',
    'tool.all': 'ALL',
    'tool.anemometer': 'Anemometer',
    'tool.empty': 'Nothing to use right now',
  },
  ru: {
    'state.brief.hint':
      'Клиент жалуется: одна спальня никогда не остывает, хотя в остальном доме комфортно. Начните с той комнаты, где всё в порядке, — нужен замер, которому можно верить.',
    'state.brief.btn': 'Начать со спальни 1',
    'state.measure.btn': 'Замерить',
    'state.measure_ref.hint': 'Замерьте поток у решётки в спальне 1 — это ваш эталон.',
    'state.goto_bedroom2.hint': 'Норма. Теперь перейдите в спальню 2 и замерьте там.',
    'state.measure_bedroom2.hint': 'Замерьте поток у решётки в спальне 2.',
    'state.goto_attic.hint':
      'Половина от спальни 1. Обе комнаты питаются от одного пленума, значит воздух теряется по дороге. Поднимитесь на чердак.',
    'state.find_disconnect.hint':
      'Проследите ответвление, идущее в спальню 2, и рассмотрите вблизи, куда оно приходит.',
    'state.reconnect.hint':
      'Флекс слетел с патрубка и сбрасывает подготовленный воздух в чердак. Наденьте его обратно и зафиксируйте.',
    'state.remeasure.hint': 'Вернитесь в спальню 2 и замерьте поток ещё раз.',
    'state.back_to_attic.hint':
      'Лучше, но до нормы всё ещё не дотягивает. Флекс уже на патрубке, значит осталось что-то другое по той же ветке. Поднимитесь на чердак снова.',
    'state.find_pinch.hint':
      'Пройдите по ветке от патрубка к другому концу и посмотрите, как она выходит из пленума.',
    'state.free_pinch.hint':
      'Пленум просел на собственный воротник и раздавил флекс в лепёшку. Освободите флекс, чтобы сечение раскрылось.',
    'state.final_check.hint': 'Теперь замерьте решётку в спальне 2 ещё раз.',
    'state.complete.hint':
      'Два дефекта на одной ветке, и комната ожила только когда не стало обоих. Ради этого и был повторный замер.',
    'hud.continue': 'Далее',
    'hud.airflow': (p: TParams) => `${p.value} м/с`,
    'hud.norm': (p: TParams) => `Норма: ${p.min}–${p.max}`,
    'anem.unit': 'м/с',
    'label.bedroom1': 'Спальня 1',
    'label.bedroom2': 'Спальня 2',
    'label.flex': 'Ответвление',
    'label.plenum': 'Пленум',
    'ui.docTitle': 'Симуляция: отсоединённый флекс',
    'overlay.title': 'Уровень пройден!',
    'overlay.sub': 'Вы устранили оба дефекта ветки и подтвердили это замером',
    'overlay.rating': 'Отлично!',
    'overlay.points': '+100 очков',
    'overlay.progress': 'Поток восстановлен: 2.5 м/с',
    'overlay.replay': 'Заново',
    'overlay.menu': 'Главное меню',
    'overlay.next': 'Далее',
    'camera.bedroom1': 'Спальня 1',
    'camera.bedroom2': 'Спальня 2',
    'camera.attic': 'Чердак',
    'camera.attic_closeup': 'Стык',
    'camera.attic_plenum': 'Пленум',
    'level.title': 'Отсоединённый флекс',
    'level.desc': 'Одна спальня никогда не остывает, хотя в остальном доме комфортно.',
    'ui.level': 'УРОВЕНЬ',
    'ui.tasks': 'ЗАДАЧИ',
    'ui.hint': 'ПОДСКАЗКА',
    'task.measure': 'Замерить обе решётки',
    'task.reconnect': 'Присоединить ответвление',
    'task.free_pinch': 'Освободить передавленный флекс',
    'task.remeasure': 'Проверить поток снова',
    'ui.inspect': 'Осмотр',
    'ui.back_to_camera': 'Назад к камере (Esc)',
    'tool.inventory': 'Инвентарь',
    'tool.suggested': 'ПОДХОДЯЩИЕ',
    'tool.all': 'ВСЕ',
    'tool.anemometer': 'Анемометр',
    'tool.empty': 'Сейчас нечего применить',
  },
  es: {
    'state.brief.hint':
      'El cliente dice que un dormitorio nunca llega a estar cómodo, aunque el resto de la casa va bien. Empieza por la habitación que sí funciona: necesitas una medida de referencia.',
    'state.brief.btn': 'Empezar por el dormitorio 1',
    'state.measure.btn': 'Medir',
    'state.measure_ref.hint':
      'Mide el flujo de aire en la rejilla del dormitorio 1: esa es tu referencia.',
    'state.goto_bedroom2.hint': 'Normal. Ahora cruza al dormitorio 2 y mide la rejilla de allí.',
    'state.measure_bedroom2.hint': 'Mide el flujo de aire en la rejilla del dormitorio 2.',
    'state.goto_attic.hint':
      'La mitad que el dormitorio 1. Los dos cuartos salen del mismo plénum, así que el aire se pierde por el camino. Sube al ático.',
    'state.find_disconnect.hint':
      'Sigue el ramal que va al dormitorio 2 y observa de cerca dónde termina.',
    'state.reconnect.hint':
      'El conducto se ha salido de su collarín y está soltando el aire tratado en el ático. Vuelve a encajarlo y fíjalo.',
    'state.remeasure.hint': 'Vuelve al dormitorio 2 y mide el flujo otra vez.',
    'state.back_to_attic.hint':
      'Mejor, pero sigue por debajo de lo normal. El conducto ya está en su collarín, así que lo que queda está en otro punto de ese ramal. Sube otra vez al ático.',
    'state.find_pinch.hint':
      'Recorre el ramal desde el collarín hasta el otro extremo y mira por dónde sale del plénum.',
    'state.free_pinch.hint':
      'El plénum se ha asentado sobre su propio collarín y ha aplastado el conducto contra él. Libéralo para que recupere su sección.',
    'state.final_check.hint': 'Ahora mide la rejilla del dormitorio 2 una vez más.',
    'state.complete.hint':
      'Dos fallos en un mismo ramal, y la habitación solo se arregló al quitar los dos. Para eso servía la segunda medición.',
    'hud.continue': 'Continuar',
    'hud.airflow': (p: TParams) => `${p.value} m/s`,
    'hud.norm': (p: TParams) => `Normal: ${p.min}–${p.max}`,
    'anem.unit': 'm/s',
    'label.bedroom1': 'Dormitorio 1',
    'label.bedroom2': 'Dormitorio 2',
    'label.flex': 'Ramal',
    'label.plenum': 'Plénum',
    'ui.docTitle': 'Simulación: conducto flexible desconectado',
    'overlay.title': '¡Nivel completado!',
    'overlay.sub': 'Corregiste los dos fallos del ramal y lo confirmaste midiendo',
    'overlay.rating': '¡Perfecto!',
    'overlay.points': '+100 puntos',
    'overlay.progress': 'Flujo restaurado a 2.5 m/s',
    'overlay.replay': 'Reiniciar',
    'overlay.menu': 'Menú principal',
    'overlay.next': 'Siguiente',
    'camera.bedroom1': 'Dormitorio 1',
    'camera.bedroom2': 'Dormitorio 2',
    'camera.attic': 'Ático',
    'camera.attic_closeup': 'La unión',
    'camera.attic_plenum': 'El plénum',
    'level.title': 'Conducto flexible desconectado',
    'level.desc': 'Un dormitorio nunca está cómodo aunque el resto de la casa va bien.',
    'ui.level': 'NIVEL',
    'ui.tasks': 'TAREAS',
    'ui.hint': 'PISTA',
    'task.measure': 'Medir ambas rejillas',
    'task.reconnect': 'Reconectar el ramal',
    'task.free_pinch': 'Liberar el conducto aplastado',
    'task.remeasure': 'Volver a medir el flujo',
    'ui.inspect': 'Inspección',
    'ui.back_to_camera': 'Volver a la cámara (Esc)',
    'tool.inventory': 'Inventario',
    'tool.suggested': 'SUGERIDO',
    'tool.all': 'TODOS',
    'tool.anemometer': 'Anemómetro',
    'tool.empty': 'Nada que usar ahora',
  },
}
