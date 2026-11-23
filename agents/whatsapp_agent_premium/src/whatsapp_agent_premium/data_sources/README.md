# Data sources

Read store and conversation evidence without changing external applications.

[Project walkthrough](../../../START_HERE.md) · [Complete code map](../../../docs/CODE_MAP.md)

## Files

- [authenticated_http_reads.py](authenticated_http_reads.py): `AuthenticatedReadOnlyHttpClient`.
- [collected_data_merging.py](collected_data_merging.py): `CollectedClientDataMerger`.
- [collected_data_validation.py](collected_data_validation.py): `CollectedClientDataValidator`.
- [combined_client_data_sources.py](combined_client_data_sources.py): `CombinedClientDataSource`.
- [https_feed_data_source.py](https_feed_data_source.py): `AuthenticatedHttpsClientDataSource`.
- [json_file_data_source.py](json_file_data_source.py): `JsonFileClientDataSource`.
- [plugin_conversation_exports.py](plugin_conversation_exports.py): `PluginConversationExportNormalizer`, `PluginConversationExportDataSource`.
- [shopify_commerce_data_source.py](shopify_commerce_data_source.py): `ShopifyCommerceReadQueries`, `ShopifyCommerceDataSource`.
- [source_factory.py](source_factory.py): `ClientDataSourceFactory`.

Keep new files and classes specific to this responsibility. See the project naming guide.
