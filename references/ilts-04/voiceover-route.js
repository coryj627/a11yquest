// Both briefs share this route. The host independently checks each transition.
export async function openPitch(reader) {
  await reader.find('heading', 'From the Storm Journal');
  await reader.find('button', 'Pitch a storm story');
  await reader.activate();
  await reader.confirmDialog('Pitch a storm story');
}

export async function changeTopic(reader, topic) {
  const before = await reader.find('popUpButton', 'Topic');
  if (!before) reader.stop('Unknown starting topic');
  if (before === topic) reader.stop('The requested topic was already selected');

  await reader.activate();
  await reader.find('menuItem', topic);
  await reader.activate();
  const after = await reader.readTopic();
  if (after !== topic) reader.stop('VoiceOver could not confirm the committed change');
  return { before, after };
}

export async function cancelPitch(reader) {
  await reader.find('button', 'Cancel');
  await reader.activate();
}
