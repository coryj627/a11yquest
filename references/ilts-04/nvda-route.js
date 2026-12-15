// The same independent route serves both pinned topic revisions.
export async function openPitch(reader) {
  await reader.find('heading', 'From the Storm Journal');
  await reader.find('button', 'Pitch a storm story');
  await reader.activate();
  await reader.confirmDialog('Pitch a storm story');
}

export async function changeTopic(reader, topic) {
  const before = await reader.find('comboBox', 'Topic');
  if (!before) reader.stop('Unknown starting topic');
  if (before === topic) reader.stop('The requested topic was already selected');

  await reader.openList();
  await reader.find('option', topic);
  await reader.commit();
  const after = await reader.readTopic();
  if (after !== topic) reader.stop('NVDA could not confirm the committed change');
  return { before, after };
}

export async function cancelPitch(reader) {
  await reader.find('button', 'Cancel');
  await reader.activate();
}
